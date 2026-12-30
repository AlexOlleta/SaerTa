import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom, createFakeDrive, type DriveClient, DriveError } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assignCodes, type DownloadDeps, downloadTask, removeDownload } from './download';
import { downloadView, isDownloaded, loadTaskRows } from './page';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const NOW = new Date('2026-10-20T08:00:00Z');
let root: string;
let courses: FixtureCourse[];
let deps: DownloadDeps;

function buildDeps(change: Partial<DownloadDeps> = {}): DownloadDeps {
  // En estos tests, el token es la propia cuenta.
  const accessTokenSubject = (token: string) => token;
  const files = new Map(
    courses.flatMap((c) =>
      c.work.flatMap((w) => w.files.map((f) => [f.id, { ...f, ownerSubject: c.teacherId }] as const)),
    ),
  );
  return {
    classroom: createFakeClassroom({
      courses: courses.map((c) => ({ ...c, teacherSubject: c.teacherId })),
      accessTokenSubject,
    }),
    drive: createFakeDrive({ files, accessTokenSubject }),
    store: new FileDownloadStore(root),
    randomInt: (max) => max - 1,
    now: () => NOW,
    ...change,
  };
}

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  courses = generateCourses({ seed: 2026, teachers });
  deps = buildDeps();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

const course = () => courses[0] as FixtureCourse;
const task = (n: number) => course().work[n] as FixtureCourse['work'][number];
const request = (n = 0, includeReturned = true) => ({
  accessToken: course().teacherId,
  owner: course().teacherId,
  courseId: course().course.id,
  workId: task(n).work.id,
  includeReturned,
});
const page = async (n = 0) => downloadView(deps.store, await loadTaskRows(deps, request(n)));
const folder = () => join(root, 'entregas', 'T01');

describe('isDownloaded', () => {
  it('is true only with something saved, and only for the account that saved it', async () => {
    const { owner, courseId, workId } = request();
    const key = { owner, courseId, workId };
    expect(await isDownloaded(deps.store, key)).toBe(false);
    await downloadTask(deps, request());
    expect(await isDownloaded(deps.store, key)).toBe(true);
    expect(await isDownloaded(deps.store, { ...key, owner: 'otra' })).toBe(false);
    expect(await isDownloaded(deps.store, { ...key, workId: 'otra' })).toBe(false);
    await removeDownload(deps, request());
    expect(await isDownloaded(deps.store, key)).toBe(false);
  });
});

describe('assignCodes', () => {
  it('gives everyone a code, keeps those given and writes no file', async () => {
    await assignCodes(deps, request(3));
    const { owner, courseId, workId } = request(3);
    const saved = () => deps.store.find({ owner, courseId, workId });
    const first = await saved();
    expect(first?.submissions).toHaveLength(task(3).submissions.length);
    expect(first?.downloadedAt).toBeNull();
    await assignCodes({ ...deps, randomInt: () => 0 }, request(3));
    expect(await saved()).toEqual(first);
    expect((await page(3)).rows).toEqual([]);
    await expect(readdir(folder())).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('does not cross with a download of the same task', async () => {
    const download = downloadTask(deps, request());
    expect(await assignCodes(deps, request())).toEqual({ ok: false, reason: 'ocupada' });
    await download;
  });
});

describe('downloadTask', () => {
  it('no name of the class reaches the files or their names', async () => {
    expect(await downloadTask(deps, request())).toMatchObject({ ok: true });
    const names = await readdir(folder());
    expect(names).toHaveLength(task(0).submissions.filter((s) => s.status !== 'missing').length);
    for (const name of names) {
      expect(name).toMatch(/^T01-A\d{2}\.md$/);
      const text = await readFile(join(folder(), name), 'utf8');
      expect(text).toContain(`[${name.slice(0, 7)}]`);
      expect(text).toContain('[correo]');
      for (const { fullName, familyName } of course().students) {
        expect(text).not.toContain(fullName);
        expect(text).not.toContain(familyName);
      }
    }
  });

  it('keeps no name on disk, only ids', async () => {
    await downloadTask(deps, request());
    const index = await readFile(join(root, '_no-compartir', 'codigos.json'), 'utf8');
    for (const { fullName, familyName } of course().students) {
      expect(index).not.toContain(fullName);
      expect(index).not.toContain(familyName);
    }
  });

  it('downloads only what is turned in, unless asked for the returned ones', async () => {
    const count = (status: string) => task(0).submissions.filter((s) => s.status === status).length;
    await downloadTask(deps, request(0, false));
    expect((await page()).rows).toHaveLength(count('turnedIn'));
    await downloadTask(deps, request(0, true));
    expect((await page()).rows).toHaveLength(count('turnedIn') + count('returned'));
  });

  it('keeps the codes and replaces the files when repeated', async () => {
    await downloadTask(deps, request());
    const before = await page();
    const [first] = before.rows;
    const submission = task(0).submissions.find((s) => s.status !== 'missing' && first?.name === nameOf(s.studentId));
    if (!first || !submission) throw new Error('sin entregas');
    // Vuelve a entregar: ahora un enlace y una respuesta escrita.
    submission.attachments = [{ kind: 'link', title: 'web', link: null }];
    submission.answer = 'Uno';
    deps = buildDeps({ randomInt: () => 0 });
    await downloadTask(deps, request());
    const after = await page();
    expect(after.rows.map((r) => [r.code, r.name])).toEqual(before.rows.map((r) => [r.code, r.name]));
    expect(after.rows[0]).toMatchObject({ files: [`${first.code}.txt`], notes: ['notFile'] });
    expect(await readdir(folder())).not.toContain(`${first.code}.md`);
  });
  const nameOf = (id: string) => course().students.find((s) => s.id === id)?.fullName;

  it('numbers several files and marks photos, scans and Word', async () => {
    const [submission] = task(2).submissions.filter((s) => s.status === 'turnedIn');
    if (!submission) throw new Error('sin entregas');
    const byType = new Map(task(2).files.map((f) => [f.mimeType, f.id]));
    expect(byType.size).toBe(3);
    submission.attachments = [...byType.values()].map((fileId) => ({ kind: 'drive', title: 'x', link: null, fileId }));
    deps = buildDeps();
    await downloadTask(deps, request(2));
    const row = (await page(2)).rows.find((r) => r.name === nameOf(submission.studentId));
    expect(row?.files.map((f) => f.slice(7)).sort()).toEqual(
      expect.arrayContaining([expect.stringMatching(/^-\d\.jpg$/), expect.stringMatching(/^-\d\.pdf$/)]),
    );
    expect(new Set(row?.notes)).toEqual(new Set(['image', 'scan']));
  });

  it('saves the images of a document and names them where they were', async () => {
    await downloadTask(deps, request(2));
    const row = (await page(2)).rows.find((r) => r.files[0]?.endsWith('.txt'));
    const [text = '', image = ''] = row?.files ?? [];
    expect(image).toBe(text.replace('-1.txt', '-2.png'));
    expect(row?.notes).toEqual(['image']);
    expect(await readFile(join(folder(), text), 'utf8')).toContain(`\n[imagen ${image}]\n`);
    const saved = (await readFile(join(folder(), image))).toString('latin1');
    for (const { fullName } of course().students) expect(saved).not.toContain(fullName);
  });

  it('warns when the author is no longer in the class', async () => {
    const [gone] = task(0).submissions.filter((s) => s.status === 'turnedIn');
    course().students = course().students.filter((s) => s.id !== gone?.studentId);
    deps = buildDeps();
    await downloadTask(deps, request());
    expect((await page()).rows.find((r) => r.name === null)?.notes).toContain('unknownAuthor');
  });

  it('a file that fails does not stop the rest', async () => {
    const broken = task(0).files[0]?.id;
    const failing = (code: 'too_big' | 'unreadable'): DriveClient => ({
      ...deps.drive,
      getMimeType: async (token, id) => {
        if (id === broken) throw new DriveError(code);
        return deps.drive.getMimeType(token, id);
      },
    });
    for (const [code, note] of [
      ['too_big', 'tooBig'],
      ['unreadable', 'unreadable'],
    ] as const) {
      expect(await downloadTask({ ...deps, drive: failing(code) }, request())).toMatchObject({ ok: true });
      const failed = (await page()).rows.filter((r) => r.files.length === 0);
      expect(failed.map((r) => r.notes)).toEqual([[note]]);
    }
  });

  it('keeps the text of a presentation that Google does not give whole', async () => {
    const asked: (string | null)[] = [];
    const drive: DriveClient = {
      getMimeType: async () => 'application/vnd.google-apps.presentation',
      read: async (_token, _id, exportAs) => {
        asked.push(exportAs);
        if (exportAs !== 'text/plain') throw new DriveError('too_big');
        return new TextEncoder().encode('Una diapositiva');
      },
    };
    await downloadTask({ ...deps, drive }, request());
    expect(new Set(asked).size).toBe(2);
    const row = (await page()).rows.find((r) => r.files.length > 0);
    expect(row?.notes).toEqual(['textOnly']);
    expect(await readFile(join(folder(), row?.files[0] ?? ''), 'utf8')).toBe('Una diapositiva\n');
  });

  it('marks unknown formats', async () => {
    const drive: DriveClient = { ...deps.drive, getMimeType: async () => 'image/heic' };
    await downloadTask({ ...deps, drive }, request());
    const { rows, folder: path } = await page();
    expect(rows.every((r) => r.notes.join() === 'unsupported')).toBe(true);
    expect(path).toBeNull();
  });

  it('stops when Drive is not available, and asks to connect again without permission', async () => {
    const failing = (code: 'api_disabled' | 'unauthorized'): DownloadDeps => ({
      ...deps,
      drive: { ...deps.drive, getMimeType: () => Promise.reject(new DriveError(code)) },
    });
    expect(await downloadTask(failing('api_disabled'), request())).toEqual({ ok: false, reason: 'drive' });
    await expect(downloadTask(failing('unauthorized'), request())).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('says that the folder cannot be written, without its path in the log', async () => {
    await writeFile(join(root, 'entregas'), 'no es una carpeta');
    expect(await downloadTask(deps, request())).toEqual({ ok: false, reason: 'carpeta' });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('saerta-test');
  });

  it('does not run twice at the same time', async () => {
    const [first, second] = await Promise.all([downloadTask(deps, request()), downloadTask(deps, request())]);
    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, reason: 'ocupada' });
  });
});

describe('no puedo ver lo de otro', () => {
  it('neither downloads, sees nor removes the task of another teacher', async () => {
    await downloadTask(deps, request());
    const other = teachers[1]?.id ?? '';
    const stranger = { ...request(), accessToken: other, owner: other };
    await expect(assignCodes(deps, stranger)).rejects.toMatchObject({ code: 'not_found' });
    await expect(downloadTask(deps, stranger)).rejects.toMatchObject({ code: 'not_found' });
    await expect(loadTaskRows(deps, stranger)).rejects.toMatchObject({ code: 'not_found' });
    await expect(removeDownload(deps, stranger)).rejects.toMatchObject({ code: 'not_found' });
    expect((await readdir(folder())).length).toBeGreaterThan(0);
  });
});

describe('removeDownload', () => {
  it('removes the files and keeps the codes', async () => {
    await removeDownload(deps, request());
    await downloadTask(deps, request());
    const codes = (await page()).rows.map((r) => r.code);
    await removeDownload(deps, request());
    expect(await readdir(folder())).toEqual([]);
    expect(await page()).toMatchObject({ rows: [], folder: null, downloadedAt: null });
    await downloadTask({ ...deps, randomInt: () => 0 }, request());
    expect((await page()).rows.map((r) => r.code)).toEqual(codes);
  });
});
