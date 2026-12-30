import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { assignCodes, downloadTask } from '#lib/server/downloads/download.ts';
import { reviewAllNotes } from '#lib/server/downloads/notes.testing.ts';
import type { CorrectionDeps } from './load';
import { loadReview, validateWork } from './review';
import { loadCorrectionPage } from './task';
import { validateTogether } from './together';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const accessTokenSubject = (token: string) => token;
const randomInt = () => 0;
let now: Date;
let root: string;
let course: FixtureCourse;
let deps: CorrectionDeps;

const task = (n: number) => course.work[n] as FixtureCourse['work'][number];
const request = (n: number) => {
  const owner = course.teacherId;
  return { accessToken: owner, owner, courseId: course.course.id, workId: task(n).work.id };
};
const byHand = async (n = 0) => (await loadCorrectionPage(deps, request(n))).byHand;
const absent = async (n = 0) => (await byHand(n)).filter((w) => w.punctuality.status === 'missing').map((w) => w.code);
const validation = async (code: string) => (await loadReview(deps, request(0), code))?.validation;
const apply = (codes: string[], grade: string, comment: string, n = 0) =>
  validateTogether(deps, request(n), { codes, grade, comment });
function connect() {
  const classroom = createFakeClassroom({
    courses: [{ ...course, teacherSubject: course.teacherId }],
    accessTokenSubject,
  });
  deps = { classroom, store: new FileDownloadStore(root), corrections: new FileCorrectionStore(root), now: () => now };
}

beforeEach(async () => {
  now = new Date('2027-06-20T08:00:00Z');
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
  connect();
  await assignCodes({ ...deps, randomInt }, request(0));
});
afterEach(() => rm(root, { recursive: true, force: true }));

it('gives everyone chosen the same, and nobody else', async () => {
  const codes = (await absent()).slice(1);
  expect(codes.length).toBeGreaterThan(1);
  expect(await apply(codes, '0', ' No consta tu entrega. ')).toEqual({ ok: true, count: codes.length, skipped: 0 });
  for (const { code, state, grade } of await byHand()) {
    const mine = codes.includes(code);
    expect({ state, grade }).toEqual({
      state: mine ? 'validated' : 'pending',
      grade: mine ? 0 : null,
    });
  }
  expect(await validation(codes[0] ?? '')).toMatchObject({ manualGrade: true, comment: 'No consta tu entrega.' });
});

it('leaves alone what is left empty', async () => {
  const code = (await absent())[0] ?? '';
  const levels = { contenido: 'c4', organizacion: 'o3', ortografia: 'r1', puntualidad: 'p0' };
  await validateWork(deps, request(0), code, { levels, points: {}, grade: '', comment: 'Bien' });
  await apply([code], '', 'Otro');
  expect(await validation(code)).toMatchObject({ grade: 8, manualGrade: false, comment: 'Otro' });
  expect((await validation(code))?.levels).toHaveLength(4);
  await apply([code], '3', '');
  expect(await validation(code)).toMatchObject({ grade: 3, manualGrade: true, levels: [], comment: 'Otro' });
});

it('a comment alone leaves no grade', async () => {
  const code = (await absent())[0] ?? '';
  expect(await apply([code], '', 'No consta tu entrega.')).toMatchObject({ ok: true });
  expect(await validation(code)).toMatchObject({ grade: null, manualGrade: false, levels: [] });
});

it('says what is wrong and saves nothing', async () => {
  const codes = await absent();
  expect(await apply([], '0', '')).toEqual({ ok: false, reason: 'none' });
  expect(await apply(['T99-A99'], '0', '')).toEqual({ ok: false, reason: 'none' });
  expect(await apply(codes, ' ', ' ')).toEqual({ ok: false, reason: 'empty' });
  expect(await apply(codes, '11', '')).toEqual({ ok: false, reason: 'grade' });
  expect(await apply(codes, '0', 'x'.repeat(100_000))).toEqual({ ok: false, reason: 'comment' });
  expect(await apply(codes, '0', 'Mira T01-A01')).toEqual({ ok: false, reason: 'code' });
  expect((await byHand()).every((w) => w.state === 'pending')).toBe(true);
});

it('never reaches a work that has to be looked at', async () => {
  const files = new Map(task(0).files.map((f) => [f.id, { ...f, ownerSubject: course.teacherId }]));
  const drive = createFakeDrive({ files, accessTokenSubject });
  await downloadTask({ ...deps, drive, randomInt }, { ...request(0), includeReturned: true });
  await reviewAllNotes(deps.store, request(0));
  const { works } = await loadCorrectionPage(deps, request(0));
  const codes = works.map((w) => w.code);
  expect(codes.length).toBeGreaterThan(0);
  expect(await apply(codes, '0', '', 0)).toEqual({ ok: false, reason: 'none' });
  const mixed = [...codes, ...(await absent(0))];
  expect(await apply(mixed, '0', '', 0)).toMatchObject({ ok: true, skipped: codes.length });
  const after = await loadCorrectionPage(deps, request(0));
  expect(after.works.every((w) => w.state === 'pending')).toBe(true);
});

it('skips whoever hands something in meanwhile', async () => {
  const [first = '', second = ''] = await absent();
  await apply([first], '0', '');
  const name = (await byHand()).find((w) => w.code === first)?.name;
  const student = course.students.find((s) => s.fullName === name);
  const late = task(0).submissions.find((s) => s.studentId === student?.id);
  Object.assign(late ?? {}, { status: 'turnedIn', turnedInAt: new Date(now.getTime() + 1) });
  connect();
  expect(await apply([first, second], '1', '')).toEqual({ ok: true, count: 1, skipped: 1 });
  expect(await validation(first)).toMatchObject({ grade: 0 });
});

it('does not touch the class of someone else', async () => {
  const codes = await absent();
  const other = teachers.find((x) => x.id !== course.teacherId)?.id ?? '';
  const theirs = { ...request(0), accessToken: other, owner: other };
  await expect(validateTogether(deps, theirs, { codes, grade: '0', comment: '' })).rejects.toThrow();
  expect((await byHand()).every((w) => w.state === 'pending')).toBe(true);
});
