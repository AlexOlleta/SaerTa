import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { preparePrompt } from '#lib/server/correction/assistant.ts';
import type { CorrectionDeps } from '#lib/server/correction/load.ts';
import { loadDownloadStep, resumeCorrection } from '#lib/server/correction/progress.ts';
import { loadCorrectionPage } from '#lib/server/correction/task.ts';
import { type DownloadDeps, downloadTask, removeDownload } from './download';
import { reviewNotes } from './notes';

// La tarea de las fotos: todas llevan aviso.
const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const accessTokenSubject = (token: string) => token;
let root: string;
let course: FixtureCourse;
let deps: CorrectionDeps & DownloadDeps;

const work = () => course.work[2] as FixtureCourse['work'][number];
const request = () => {
  const owner = course.teacherId;
  return { accessToken: owner, owner, courseId: course.course.id, workId: work().work.id };
};
const classroom = () =>
  createFakeClassroom({ courses: [{ ...course, teacherSubject: course.teacherId }], accessTokenSubject });
const download = () => downloadTask(deps, { ...request(), includeReturned: true });
const step = () => loadDownloadStep(deps, request());
const pending = async () => (await step()).rows.flatMap((r) => r.notes.filter((n) => !r.reviewed.includes(n)));
const review = async (reviewed = true) => {
  for (const { code, notes } of (await step()).rows)
    for (const note of notes)
      expect(await reviewNotes(deps, request(), { code, notes: [note], reviewed })).toEqual({ ok: true });
};

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
  const files = new Map(work().files.map((f) => [f.id, { ...f, ownerSubject: course.teacherId }]));
  let next = 0;
  deps = {
    classroom: classroom(),
    drive: createFakeDrive({ files, accessTokenSubject }),
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    randomInt: (max) => next++ % max,
    now: () => new Date('2026-10-20T08:00:00Z'),
  };
  await download();
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('reviewNotes', () => {
  it('opens the next step only with every note reviewed', async () => {
    const codes = (await step()).rows.filter((r) => r.files.length > 0).map((r) => r.code);
    expect((await step()).progress).toMatchObject({ current: 'download' });
    expect((await step()).progress.toReview).toBeGreaterThan(0);
    expect(await preparePrompt(deps, request(), codes)).toEqual({ ok: false, reason: 'notes' });
    await review();
    expect(await pending()).toEqual([]);
    expect((await step()).progress).toMatchObject({ current: 'validate', toReview: 0 });
    expect(await resumeCorrection(deps, request())).toEqual({ ok: true, step: 'validate' });
    expect(await preparePrompt(deps, request(), codes)).toMatchObject({ ok: true });
    const { works } = await loadCorrectionPage(deps, request());
    expect(works.every((w) => w.reviewed.join() === w.notes.join())).toBe(true);
    await review(false);
    expect((await step()).progress.current).toBe('download');
  });

  it('downloading the same again keeps what was reviewed; anything new has to be looked at', async () => {
    await review();
    await download();
    expect(await pending()).toEqual([]);

    // Otro contenido con el mismo aviso.
    const [row] = (await step()).rows.filter((r) => r.files.length > 0 && r.notes.length > 0);
    const [file = ''] = row?.files ?? [];
    await deps.store.write(1, file, new Uint8Array([1]));
    await download();
    expect(await pending()).toEqual(row?.notes);

    // Ha vuelto a entregar.
    await review();
    const again = work().submissions.find((s) => s.status === 'turnedIn');
    if (!again) throw new Error('sin entregas');
    again.turnedInAt = new Date('2026-10-20T09:00:00Z');
    deps = { ...deps, classroom: classroom() };
    await download();
    expect((await step()).progress.toReview).toBe(1);

    await review();
    await removeDownload(deps, request());
    await download();
    expect((await pending()).length).toBeGreaterThan(1);
  });

  it('says so if the note is not there or the task is being downloaded', async () => {
    const [row] = (await step()).rows;
    const input = { code: row?.code ?? '', notes: row?.notes ?? [], reviewed: true };
    expect(await reviewNotes(deps, request(), { ...input, notes: ['otro'] })).toEqual({ ok: false, reason: 'aviso' });
    expect(await reviewNotes(deps, request(), { ...input, code: 'T01-A00' })).toEqual({ ok: false, reason: 'aviso' });
    const running = download();
    expect(await reviewNotes(deps, request(), input)).toEqual({ ok: false, reason: 'ocupada' });
    await running;
  });

  it('no puedo ver lo de otro', async () => {
    const [row] = (await step()).rows;
    const other = teachers[1]?.id ?? '';
    const input = { code: row?.code ?? '', notes: row?.notes ?? [], reviewed: true };
    const stranger = { ...request(), accessToken: other, owner: other };
    await expect(reviewNotes(deps, stranger, input)).rejects.toMatchObject({ code: 'not_found' });
    expect((await pending()).length).toBeGreaterThan(0);
  });
});
