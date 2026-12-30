import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import {
  createFakeClassroom,
  createFakeDrive,
  createFakeDriveCopy,
  type DriveCopyClient,
  DriveError,
} from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadTask, removeDownload } from '../downloads/download';
import { type CopyDeps, loadCopyPage, restoreCopy, saveCopy } from './copy';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const courses = generateCourses({ seed: 2026, teachers });
const course = courses[0] as FixtureCourse;
const NOW = new Date('2026-10-20T08:00:00Z');
// En estos tests, el token es la propia cuenta.
const accessTokenSubject = (token: string) => token;
const classroom = createFakeClassroom({
  courses: courses.map((c) => ({ ...c, teacherSubject: c.teacherId })),
  accessTokenSubject,
});
const files = new Map(
  courses.flatMap((c) =>
    c.work.flatMap((w) => w.files.map((f) => [f.id, { ...f, ownerSubject: c.teacherId }] as const)),
  ),
);
const drive = createFakeDrive({ files, accessTokenSubject });
const request = (n = 0) => ({
  accessToken: course.teacherId,
  owner: course.teacherId,
  courseId: course.course.id,
  workId: course.work[n]?.work.id ?? '',
});

let roots: string[];
let copies: DriveCopyClient;
let ids: number;
let desk: CopyDeps;
let laptop: CopyDeps;

/** Otro ordenador: otra carpeta y el mismo Drive. */
async function computer(): Promise<CopyDeps> {
  const root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  roots.push(root);
  return {
    classroom,
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    now: () => NOW,
    copies,
    newId: () => `00000000-0000-4000-8000-${String(ids++).padStart(12, '0')}`,
  };
}
const download = (deps: CopyDeps, n = 0) =>
  downloadTask({ ...deps, drive, randomInt: (max) => max - 1 }, { ...request(n), includeReturned: true });
async function correct(deps: CopyDeps, comment: string) {
  const task = await deps.store.find(request());
  if (!task) throw new Error('sin tarea');
  const id = task.submissions[0]?.submissionId ?? '';
  const validation = { at: NOW, levels: [], grade: 8, manualGrade: true, comment };
  await deps.corrections.change(task, [id], (c) => ({ ...c, validation }));
  await deps.corrections.setGuidance(task, 'Mira T01-A99.\nT01-A98 también.');
  return id;
}
const page = (deps: CopyDeps) => loadCopyPage(deps, request(), true);
const folder = (deps: CopyDeps, task = 1) => deps.store.folder(task);

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  roots = [];
  ids = 1;
  copies = createFakeDriveCopy({ accessTokenSubject });
  [desk, laptop] = [await computer(), await computer()];
});
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

describe('saveCopy and restoreCopy', () => {
  it('leaves the same works, codes and corrections in another computer', async () => {
    await download(desk);
    const id = await correct(desk, 'Bien');
    const saved = await saveCopy(desk, request(), false);
    expect(saved).toMatchObject({ ok: true });
    expect(await page(laptop)).toMatchObject({ files: 0, copy: { at: NOW, known: false } });

    expect(await restoreCopy(laptop, request(), false)).toEqual(saved);
    const [here, there] = [await desk.store.find(request()), await laptop.store.find(request())];
    expect(there).toEqual(here);
    for (const name of await readdir(folder(desk))) {
      expect(await readFile(join(folder(laptop), name))).toEqual(await readFile(join(folder(desk), name)));
    }
    if (!there) throw new Error('sin tarea');
    expect((await laptop.corrections.read(there)).get(id)?.validation?.comment).toBe('Bien');
    expect(await laptop.corrections.guidance(there)).toContain('T01-A98');
    expect((await page(laptop)).copy?.known).toBe(true);
  });

  it('changes the codes if the number belongs to another task here', async () => {
    await download(desk);
    await correct(desk, 'Como T01-A99');
    await saveCopy(desk, request(), false);
    await download(laptop, 1);
    expect(await restoreCopy(laptop, request(), false)).toMatchObject({ ok: true });
    const task = await laptop.store.find(request());
    expect(task?.number).toBe(2);
    if (!task) return;
    const names = await readdir(folder(laptop, 2));
    expect(names.sort()).toEqual(task.submissions.flatMap((s) => s.files).sort());
    for (const name of names) {
      const content = await readFile(join(folder(laptop, 2), name), 'utf8');
      expect(content).toContain(`[${name.slice(0, 7)}]`);
      expect(content).not.toContain('T01-A');
    }
    expect(await laptop.corrections.guidance(task)).toBe('Mira T02-A99.\nT02-A98 también.');
    expect(JSON.stringify([...(await laptop.corrections.read(task)).values()])).toContain('Como T02-A99');
  });

  it('no name of the class reaches Drive', async () => {
    await download(desk);
    await saveCopy(desk, request(), false);
    const token = request().accessToken;
    const all = await copies.find(token, {});
    expect(all.length).toBeGreaterThan(5);
    for (const item of all) {
      const content = new TextDecoder().decode(await copies.read(token, item.id));
      for (const { fullName, familyName } of course.students) {
        expect(item.name + JSON.stringify(item.props) + content).not.toContain(fullName);
        expect(content).not.toContain(familyName);
      }
    }
  });

  it('uploads only what has changed and bins what is left over', async () => {
    await download(desk);
    await saveCopy(desk, request(), false);
    const upload = vi.spyOn(copies, 'upload');
    await saveCopy(desk, request(), false);
    // Solo los códigos y las correcciones.
    expect(upload).toHaveBeenCalledTimes(1);
    const task = await desk.store.find(request());
    const [first] = task?.submissions.filter((s) => s.files.length > 0) ?? [];
    if (!task || !first) throw new Error('sin trabajos');
    first.files = [];
    await desk.store.save(task);
    const before = (await page(desk)).copy?.files ?? 0;
    await saveCopy(desk, request(), false);
    expect((await page(desk)).copy?.files).toBe(before - 1);
  });
});

describe('asking before replacing', () => {
  it('a copy saved from another computer', async () => {
    for (const deps of [desk, laptop]) await download(deps);
    await saveCopy(desk, request(), false);
    expect(await saveCopy(laptop, request(), false)).toEqual({ ok: false, reason: 'otra' });
    expect(await saveCopy(laptop, request(), true)).toMatchObject({ ok: true });
    // Y ahora es este el que se ha quedado atrás.
    expect((await page(desk)).copy?.known).toBe(false);
    expect(await saveCopy(desk, request(), false)).toEqual({ ok: false, reason: 'otra' });
  });

  it('a copy with works, when there are none here', async () => {
    await download(desk);
    await saveCopy(desk, request(), false);
    await removeDownload(desk, request());
    expect(await saveCopy(desk, request(), false)).toEqual({ ok: false, reason: 'sinAdjuntos' });
    expect(await restoreCopy(desk, request(), false)).toMatchObject({ ok: true });
    expect((await readdir(folder(desk))).length).toBeGreaterThan(0);
  });

  it('what is already here', async () => {
    await download(desk);
    const id = await correct(desk, 'Antes');
    await saveCopy(desk, request(), false);
    await correct(desk, 'Después');
    const task = await desk.store.find(request());
    if (!task) throw new Error('sin tarea');
    const comment = async () => (await desk.corrections.read(task)).get(id)?.validation?.comment;
    expect(await restoreCopy(desk, request(), false)).toEqual({ ok: false, reason: 'local' });
    expect(await comment()).toBe('Después');
    await restoreCopy(desk, request(), true);
    expect(await comment()).toBe('Antes');
  });

  it('a pending scheduled sending never travels nor is lost', async () => {
    await download(desk);
    const task = await desk.store.find(request());
    if (!task) throw new Error('sin tarea');
    const at = new Date(NOW.getTime() + 60_000);
    const id = '00000000-0000-4000-8000-000000000999';
    await desk.corrections.setSchedule(task, { id, at, choice: 'both', items: [] });
    await saveCopy(desk, request(), false);
    expect(await restoreCopy(desk, request(), true)).toEqual({ ok: false, reason: 'programado' });
    await restoreCopy(laptop, request(), false);
    expect(await laptop.corrections.schedule(task)).toBeNull();
  });
});

describe('when something is wrong', () => {
  it('no puedo ver lo de otro: neither the class nor the copy', async () => {
    await download(desk);
    await saveCopy(desk, request(), false);
    const accessToken = courses.find((c) => c.teacherId !== course.teacherId)?.teacherId ?? '';
    const other = { ...request(), accessToken, owner: accessToken };
    for (const run of [saveCopy, restoreCopy]) {
      await expect(run(laptop, other, true)).rejects.toMatchObject({ name: 'ClassroomError' });
    }
    await expect(loadCopyPage(laptop, other, true)).rejects.toMatchObject({ name: 'ClassroomError' });
  });

  it('says there is nothing to save or bring', async () => {
    expect(await saveCopy(desk, request(), false)).toEqual({ ok: false, reason: 'nada' });
    expect(await restoreCopy(desk, request(), false)).toEqual({ ok: false, reason: 'sinCopia' });
  });

  it('does not save an incomplete copy', async () => {
    await download(desk);
    const [name = ''] = await readdir(folder(desk));
    await rm(join(folder(desk), name));
    expect(await saveCopy(desk, request(), false)).toEqual({ ok: false, reason: 'faltan' });
    expect(await copies.find(request().accessToken, {})).toEqual([]);
  });

  it.each(['work', 'copy'])('a damaged copy (%s) changes nothing here', async (kind) => {
    await download(desk);
    await saveCopy(desk, request(), false);
    const token = request().accessToken;
    const [item] = await copies.find(token, { saerta: kind });
    if (!item) throw new Error('sin copia');
    if (kind === 'work') await copies.trash(token, item.id);
    else
      await copies.upload(token, { ...item, parent: null, mimeType: '' }, new TextEncoder().encode('{"a":1}'), item.id);
    expect(await restoreCopy(laptop, request(), false)).toEqual({ ok: false, reason: 'ilegible' });
    expect(await laptop.store.find(request())).toBeNull();
  });

  it.each([
    ['unreadable', 'corte'],
    ['full', 'lleno'],
    ['api_disabled', 'drive'],
  ] as const)('explains %s and can be tried again', async (code, reason) => {
    await download(desk);
    const upload = vi.spyOn(copies, 'upload').mockRejectedValueOnce(new DriveError(code));
    expect(await saveCopy(desk, request(), false)).toEqual({ ok: false, reason });
    upload.mockRestore();
    expect(await saveCopy(desk, request(), false)).toMatchObject({ ok: true });
    vi.spyOn(copies, 'find').mockRejectedValueOnce(new DriveError(code));
    expect(await page(desk)).toMatchObject({ failure: reason, copy: null });
  });

  it('asks for the permission again when Google no longer accepts it', async () => {
    vi.spyOn(copies, 'find').mockRejectedValue(new DriveError('unauthorized'));
    await expect(page(desk)).rejects.toMatchObject({ name: 'ClassroomError', code: 'unauthorized' });
    expect(await loadCopyPage(desk, request(), false)).toMatchObject({ copy: null, failure: null });
  });
});
