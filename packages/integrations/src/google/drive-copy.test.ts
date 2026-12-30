import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DRIVE_API } from './drive';
import { createDriveCopyClient, DRIVE_COPY_SCOPE, DRIVE_UPLOAD_API } from './drive-copy';
import { createFakeDriveCopy } from './fake-drive-copy';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
const drive = createDriveCopyClient();
const item = { name: 'T01-A07.md', parent: 'carpeta', props: { saerta: 'work' }, mimeType: 'text/markdown' };
const bytes = new TextEncoder().encode('hola');

describe('createDriveCopyClient', () => {
  it('finds only its own marked files, page by page', async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(DRIVE_API, ({ request }) => {
        const query = new URL(request.url).searchParams;
        queries.push(query);
        return HttpResponse.json(
          query.get('pageToken')
            ? { files: [{ id: 'b', name: 'B' }] }
            : { nextPageToken: 'mas', files: [{ id: 'a', name: 'A', md5Checksum: 'm', appProperties: { task: 't' } }] },
        );
      }),
    );
    expect(await drive.find('token', { task: "c'1" })).toEqual([
      { id: 'a', name: 'A', md5: 'm', props: { task: 't' } },
      { id: 'b', name: 'B', md5: null, props: {} },
    ]);
    expect(queries[0]?.get('q')).toBe(
      "'me' in owners and trashed = false and appProperties has { key='task' and value='c\\'1' }",
    );
    expect(queries[1]?.get('pageToken')).toBe('mas');
  });

  it('creates folders and moves files to the bin', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(DRIVE_API, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ id: 'nueva' });
      }),
      http.patch(`${DRIVE_API}/viejo`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ id: 'viejo' });
      }),
    );
    expect(await drive.createFolder('t', { name: 'SaerTa', parent: null, props: { saerta: 'root' } })).toBe('nueva');
    await drive.trash('t', 'viejo');
    expect(bodies).toEqual([
      { name: 'SaerTa', appProperties: { saerta: 'root' }, mimeType: 'application/vnd.google-apps.folder' },
      { trashed: true },
    ]);
  });

  it.each([
    ['a new file, in its folder', null, 'POST', ['carpeta']],
    ['over the old one, without moving it', 'viejo', 'PATCH', undefined],
  ])('uploads %s', async (_name, replaceId, method, parents) => {
    const calls: { method: string; body: string }[] = [];
    const start = async ({ request }: { request: Request }) => {
      calls.push({ method: request.method, body: await request.text() });
      return new HttpResponse(null, { headers: { location: `${DRIVE_UPLOAD_API}?upload_id=1` } });
    };
    server.use(
      http.post(DRIVE_UPLOAD_API, start),
      http.patch(`${DRIVE_UPLOAD_API}/viejo`, start),
      http.put(DRIVE_UPLOAD_API, async ({ request }) => {
        calls.push({ method: request.method, body: await request.text() });
        return HttpResponse.json({ id: 'x' });
      }),
    );
    await drive.upload('t', item, bytes, replaceId);
    expect(calls.map((c) => c.method)).toEqual([method, 'PUT']);
    expect(JSON.parse(calls[0]?.body ?? '')).toEqual({
      name: 'T01-A07.md',
      appProperties: { saerta: 'work' },
      mimeType: 'text/markdown',
      ...(parents ? { parents } : {}),
    });
    expect(calls[1]?.body).toBe('hola');
  });

  it.each(['https://malo.test/x', 'http://www.googleapis.com/x', ''])(
    'never sends the work to %j',
    async (location) => {
      server.use(http.post(DRIVE_UPLOAD_API, () => new HttpResponse(null, { headers: { location } })));
      await expect(drive.upload('t', item, bytes, null)).rejects.toMatchObject({ code: 'unreadable' });
    },
  );

  it('says when Drive is full or the permission is gone', async () => {
    const fails = (status: number, reason: string) =>
      server.use(
        http.post(DRIVE_API, () => HttpResponse.json({ error: { errors: [{ reason }], message: 'x' } }, { status })),
      );
    const create = () => drive.createFolder('t', { name: 'n', parent: null, props: {} });
    fails(403, 'storageQuotaExceeded');
    await expect(create()).rejects.toMatchObject({ code: 'full' });
    fails(401, 'authError');
    await expect(create()).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('reads a file and does not send an id with another shape', async () => {
    server.use(http.get(`${DRIVE_API}/a`, () => HttpResponse.text('hola')));
    expect(new TextDecoder().decode(await drive.read('t', 'a'))).toBe('hola');
    await expect(drive.read('t', '../about')).rejects.toMatchObject({ code: 'unreadable' });
    await expect(drive.trash('t', 'a/b')).rejects.toMatchObject({ code: 'unreadable' });
  });
});

describe('createFakeDriveCopy', () => {
  it('no puedo ver lo de otro: each account only finds, reads and changes its own', async () => {
    const fake = createFakeDriveCopy({
      accessTokenSubject: (token, scope) => (scope === DRIVE_COPY_SCOPE && token !== 'sin' ? token : null),
    });
    await fake.upload('ana', item, bytes, null);
    const [mine] = await fake.find('ana', { saerta: 'work' });
    const id = mine?.id ?? '';
    expect(await fake.read('ana', id)).toEqual(bytes);
    expect(await fake.find('leo', {})).toEqual([]);
    await expect(fake.read('leo', id)).rejects.toMatchObject({ code: 'unreadable' });
    await expect(fake.upload('leo', item, bytes, id)).rejects.toMatchObject({ code: 'unreadable' });
    await expect(fake.trash('leo', id)).rejects.toMatchObject({ code: 'unreadable' });
    await expect(fake.find('sin', {})).rejects.toMatchObject({ code: 'unauthorized' });
    await fake.trash('ana', id);
    expect(await fake.find('ana', {})).toEqual([]);
  });
});
