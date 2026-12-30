import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { hasWork } from '@saerta/domain';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type DownloadDeps, downloadTask, removeDownload } from '#lib/server/downloads/download.ts';
import { loadHandoverPage, markPassed } from './handover';
import type { CorrectionDeps } from './load';
import { loadDownloadStep, resumeCorrection } from './progress';
import { validateWork } from './review';
import { loadCorrectionPage } from './task';

const accessTokenSubject = (token: string) => token;
let root: string;
let course: FixtureCourse;
let deps: CorrectionDeps & DownloadDeps;

const task = (n: number) => course.work[n] as FixtureCourse['work'][number];
const request = (n = 0) => {
  const owner = course.teacherId;
  return { accessToken: owner, owner, courseId: course.course.id, workId: task(n).work.id };
};
const download = () => downloadTask(deps, { ...request(), includeReturned: false });
const step = async (n = 0) => {
  const result = await resumeCorrection(deps, request(n));
  return result.ok ? result.step : result.reason;
};
const counts = async (n = 0) =>
  (await loadDownloadStep(deps, request(n))).progress.steps.map((s) => `${s.done}/${s.total}`);
const validate = (code: string, n = 0, grade = '5') =>
  validateWork(deps, request(n), code, { levels: {}, points: {}, grade, comment: 'Bien' });
const pass = async (code: string) => {
  const version = (await loadHandoverPage(deps, request())).works.find((w) => w.code === code)?.version ?? '';
  return markPassed(deps, request(), code, version);
};

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
  course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
  const files = new Map(task(0).files.map((f) => [f.id, { ...f, ownerSubject: course.teacherId }]));
  let next = 0;
  deps = {
    classroom: createFakeClassroom({ courses: [{ ...course, teacherSubject: course.teacherId }], accessTokenSubject }),
    drive: createFakeDrive({ files, accessTokenSubject }),
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    randomInt: (max) => next++ % max,
    now: () => new Date('2026-10-20T08:00:00Z'),
  };
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('resumeCorrection', () => {
  it('goes from one step to the next as each one is finished', async () => {
    const total = task(0).submissions.filter((s) => s.status === 'turnedIn').length;
    expect(await step()).toBe('download');
    expect(await counts()).toEqual([`0/${total}`, '0/0', '0/0']);
    await download();
    expect(await step()).toBe('validate');
    const codes = (await loadCorrectionPage(deps, request())).works.map((w) => w.code);
    expect(codes).toHaveLength(total);
    const [first = '', ...rest] = codes;
    // Solo con comentario: con decir que está puesto, ya está todo.
    await validate(first, 0, '');
    expect(await step()).toBe('validate');
    expect(await counts()).toEqual([`${total}/${total}`, `1/${total}`, `0/${total}`]);
    for (const code of rest) await validate(code);
    expect(await step()).toBe('publish');
    await pass(first);
    // A este le falta la nota: el comentario solo no basta.
    await pass(rest[0] ?? '');
    expect(await counts()).toEqual([`${total}/${total}`, `${total}/${total}`, `1/${total}`]);
    expect(await step()).toBe('publish');
  });

  it('deleting the files does not lose what is validated', async () => {
    await download();
    const [code = ''] = (await loadCorrectionPage(deps, request())).works.map((w) => w.code);
    await validate(code);
    await removeDownload(deps, request());
    const { progress } = await loadDownloadStep(deps, request());
    expect(progress.steps.map((s) => s.open)).toEqual([true, true, true]);
  });

  it('without files, only waits for those who turned it in', async () => {
    const turnedIn = task(3).submissions.filter((s) => s.status === 'turnedIn');
    expect(turnedIn.some(hasWork)).toBe(false);
    expect(await step(3)).toBe('validate');
    expect(await counts(3)).toEqual(['0/0', `0/${turnedIn.length}`, `0/${turnedIn.length}`]);
    const { byHand } = await loadCorrectionPage(deps, request(3));
    for (const { code, punctuality } of byHand) if (punctuality.status !== 'missing') await validate(code, 3);
    expect(await step(3)).toBe('publish');
  });

  it('is not for the course of another teacher', async () => {
    await expect(resumeCorrection(deps, { ...request(), accessToken: 'otra', owner: 'otra' })).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
