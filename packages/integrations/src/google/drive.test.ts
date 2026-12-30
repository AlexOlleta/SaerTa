import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createDriveClient, DRIVE_API, DRIVE_SCOPE, MAX_FILE_BYTES } from './drive';
import { createFakeDrive } from './fake-drive';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
const drive = createDriveClient();
const googleError = (status: number, reason: string) =>
  HttpResponse.json({ error: { errors: [{ reason }], message: 'dato privado' } }, { status });

describe('createDriveClient', () => {
  it('asks only for the type, never for the name', async () => {
    let request: Request | undefined;
    server.use(
      http.get(`${DRIVE_API}/f1`, (info) => {
        request = info.request;
        return HttpResponse.json({ mimeType: 'application/pdf' });
      }),
    );
    expect(await drive.getMimeType('token', 'f1')).toBe('application/pdf');
    expect(new URL(request?.url ?? '').searchParams.get('fields')).toBe('mimeType');
    expect(request?.headers.get('authorization')).toBe('Bearer token');
  });

  it('downloads files and exports Google documents', async () => {
    server.use(
      http.get(`${DRIVE_API}/f1`, ({ request }) =>
        HttpResponse.text(new URL(request.url).searchParams.get('alt') === 'media' ? 'original' : 'mal'),
      ),
      http.get(`${DRIVE_API}/f1/export`, ({ request }) =>
        HttpResponse.text(new URL(request.url).searchParams.get('mimeType') ?? ''),
      ),
    );
    const text = async (exportAs: string | null) => Buffer.from(await drive.read('t', 'f1', exportAs)).toString();
    expect(await text(null)).toBe('original');
    expect(await text('text/markdown')).toBe('text/markdown');
  });

  it.each([
    [401, 'authError', 'unauthorized'],
    [403, 'accessNotConfigured', 'api_disabled'],
    [403, 'exportSizeLimitExceeded', 'too_big'],
    [403, 'insufficientFilePermissions', 'unreadable'],
    [404, 'notFound', 'unreadable'],
    [500, '', 'unreadable'],
  ])('%s %s is %s, without the text of Google', async (status, reason, code) => {
    server.use(http.get(`${DRIVE_API}/f1`, () => googleError(status, reason)));
    const error = await drive.read('t', 'f1', null).catch((e: unknown) => e);
    expect(error).toMatchObject({ code });
    expect(String(error)).not.toContain('privado');
  });

  it('a strange answer or a network failure only affects that file', async () => {
    server.use(
      http.get(`${DRIVE_API}/raro`, () => HttpResponse.json([])),
      http.get(`${DRIVE_API}/caido`, () => HttpResponse.error()),
      http.get(`${DRIVE_API}/html`, () => new HttpResponse('<p>', { status: 502 })),
    );
    for (const id of ['raro', 'caido', 'html']) {
      await expect(drive.getMimeType('t', id)).rejects.toMatchObject({ code: 'unreadable' });
    }
  });

  it('stops reading a file that is too big', async () => {
    server.use(http.get(`${DRIVE_API}/f1`, () => HttpResponse.arrayBuffer(new ArrayBuffer(MAX_FILE_BYTES + 1))));
    await expect(drive.read('t', 'f1', null)).rejects.toMatchObject({ code: 'too_big' });
  });

  it('does not send an id with another shape', async () => {
    await expect(drive.getMimeType('t', '../about')).rejects.toMatchObject({ code: 'unreadable' });
    await expect(drive.read('t', 'a/b', null)).rejects.toMatchObject({ code: 'unreadable' });
  });
});

describe('createFakeDrive', () => {
  const file = { ownerSubject: 'ana', mimeType: 'text/plain', bytes: new Uint8Array([1]) };
  const fake = createFakeDrive({
    files: new Map([['f1', file]]),
    accessTokenSubject: (token, scope) => (scope === DRIVE_SCOPE && token !== 'sin-drive' ? token : null),
  });

  it('no puedo ver lo de otro: only its owner reads a file', async () => {
    expect(await fake.getMimeType('ana', 'f1')).toBe('text/plain');
    expect(await fake.read('ana', 'f1', null)).toEqual(file.bytes);
    await expect(fake.read('leo', 'f1', null)).rejects.toMatchObject({ code: 'unreadable' });
    await expect(fake.read('ana', 'f2', null)).rejects.toMatchObject({ code: 'unreadable' });
    await expect(fake.read('sin-drive', 'f1', null)).rejects.toMatchObject({ code: 'unauthorized' });
  });
});
