import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { ClassroomError, createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadTask } from '#lib/server/downloads/download.ts';
import { reviewAllNotes } from '#lib/server/downloads/notes.testing.ts';
import { loadHandoverPage, markPassed, unmarkPassed } from './handover';
import type { CorrectionDeps } from './load';
import { reopenWork, validateWork } from './review';
import { loadCorrectionPage } from './task';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const accessTokenSubject = (token: string) => token;
const LEVELS = { contenido: 'c4', organizacion: 'o3', ortografia: 'r1', puntualidad: 'p0' };
const input = { levels: LEVELS, points: { contenido: '3,5' }, grade: '', comment: 'Bien' };
let now: Date;
let root: string;
let course: FixtureCourse;
let work: FixtureCourse['work'][number];
let deps: CorrectionDeps;
let request: { accessToken: string; owner: string; courseId: string; workId: string };
let codes: string[];

const page = () => loadHandoverPage(deps, request);
const only = async () => (await page()).works[0];
const validate = (code: string, change: object = {}) => validateWork(deps, request, code, { ...input, ...change });
const later = () => {
  now = new Date(now.getTime() + 60_000);
};
/** La entrega de ese trabajo tal como está en el Classroom inventado. */
async function inClassroom(code: string) {
  const name = (await page()).works.find((w) => w.code === code)?.name;
  const student = course.students.find((s) => s.fullName === name);
  const found = work.submissions.find((s) => s.studentId === student?.id);
  if (!found) throw new Error('sin entrega');
  return found;
}
function connect(): void {
  const classroom = createFakeClassroom({
    courses: [{ ...course, teacherSubject: course.teacherId }],
    accessTokenSubject,
  });
  deps = { ...deps, classroom };
}

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  now = new Date('2026-10-20T08:00:00Z');
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
  work = course.work[0] as typeof work;
  for (const s of work.submissions) Object.assign(s, { draftGrade: null, assignedGrade: null, rubricGrades: [] });
  const owner = course.teacherId;
  request = { accessToken: owner, owner, courseId: course.course.id, workId: work.work.id };
  deps = {
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    now: () => now,
  } as CorrectionDeps;
  connect();
  const files = new Map(work.files.map((f) => [f.id, { ...f, ownerSubject: owner }]));
  const drive = createFakeDrive({ files, accessTokenSubject });
  let next = 0;
  await downloadTask({ ...deps, drive, randomInt: (max) => next++ % max }, { ...request, includeReturned: true });
  await reviewAllNotes(deps.store, request);
  codes = (await loadCorrectionPage(deps, request)).works.map((w) => w.code);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe('loadHandoverPage', () => {
  it('shows only what is validated, in the order of the class', async () => {
    expect(await page()).toMatchObject({ works: [], notValidated: codes.length });
    for (const code of codes.slice(0, 3)) await validate(code);
    const { works, notValidated } = await page();
    expect(notValidated).toBe(codes.length - 3);
    expect(works.map((w) => w.code).sort()).toEqual(codes.slice(0, 3).sort());
    const roster = [...course.students].sort((a, b) => a.familyName.localeCompare(b.familyName, 'es'));
    const positions = works.map((w) => roster.findIndex((s) => s.fullName === w.name));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(works[0]).toMatchObject({ grade: 7.5, comment: 'Bien', state: 'pending', rubricChanged: false });
    expect(works[0]?.criteria[0]).toMatchObject({ title: 'Contenido', points: 3.5, manualPoints: true });
  });

  it('checks against Classroom', async () => {
    const [code = ''] = codes;
    await validate(code);
    const matches = async () => {
      connect();
      const shown = await only();
      return [shown?.gradeMatch, ...(shown?.criteria.map((c) => c.match) ?? [])];
    };
    expect(await matches()).toEqual(['missing', 'missing', 'missing', 'missing', 'missing']);
    // El comentario ya está escrito, aunque en Classroom falte todo lo demás.
    expect(await only()).toMatchObject({ status: 'none', phase: 'draft' });
    const submission = await inClassroom(code);
    submission.draftGrade = 7.5;
    submission.rubricGrades = [
      { criterionId: 'contenido', levelId: 'c2', points: 3.5 },
      { criterionId: 'organizacion', levelId: 'o1', points: 1 },
    ];
    expect(await matches()).toEqual(['same', 'same', 'different', 'missing', 'missing']);
    expect(await only()).toMatchObject({ status: 'check', phase: 'draft' });
    submission.rubricGrades = [];
    for (const c of (await only())?.criteria ?? [])
      submission.rubricGrades.push({
        criterionId: c.id,
        levelId: LEVELS[c.id as keyof typeof LEVELS],
        points: c.points,
      });
    connect();
    expect(await only()).toMatchObject({ status: 'same', phase: 'ready' });
  });

  it('says when the rubric changed or cannot be read', async () => {
    await validate(codes[0] ?? '');
    work.rubric = { criteria: work.rubric?.criteria.slice(1) ?? [] };
    connect();
    expect(await only()).toMatchObject({ rubricChanged: true, status: 'check', phase: 'check' });
    const getRubric = () => Promise.reject(new ClassroomError('forbidden', 403));
    deps = { ...deps, classroom: { ...deps.classroom, getRubric } };
    expect(await page()).toMatchObject({
      rubricUnavailable: true,
      works: [{ rubricChanged: false, criteria: [], status: 'none', phase: 'draft' }],
    });
  });
});

describe('what the extension gets', () => {
  it('only what can be filled without doubt, and never the comment', async () => {
    const [code = '', second = ''] = codes;
    for (const c of [code, second]) await validate(c);
    const [mine, other] = [await inClassroom(code), await inClassroom(second)];
    mine.status = 'turnedIn';
    other.status = 'returned';
    connect();
    const { extension, byHand, works: shown } = await page();
    // Lo ya devuelto y distinto no va en borrador: hay que mirarlo.
    expect(byHand).toEqual([]);
    expect(Object.fromEntries(shown.map((w) => [w.code, w.phase]))).toEqual({ [code]: 'draft', [second]: 'check' });
    expect(extension).toMatchObject([{ link: mine.link, grade: 7.5, maxPoints: 10 }]);
    expect(extension[0]?.criteria[0]).toEqual({ id: 'contenido', title: 'Contenido', points: 3.5, max: 4 });
    expect(JSON.stringify(extension)).not.toContain('Bien');
  });

  it('nothing already placed, without a grade or with a rubric that cannot be read', async () => {
    const [code = ''] = codes;
    await validate(code);
    const mine = await inClassroom(code);
    mine.status = 'turnedIn';
    connect();
    const left = async () => {
      const { extension, byHand } = await page();
      return [extension.length, byHand.length];
    };
    expect(await left()).toEqual([1, 0]);
    const { classroom } = deps;
    deps = {
      ...deps,
      classroom: { ...classroom, getRubric: () => Promise.reject(new ClassroomError('forbidden', 403)) },
    };
    expect(await left()).toEqual([0, 1]);
    deps = { ...deps, classroom };
    // El comentario puesto a mano no quita que falte la nota.
    await markPassed(deps, request, code, (await only())?.version ?? '');
    expect(await left()).toEqual([1, 0]);
    await unmarkPassed(deps, request, code);
    mine.draftGrade = 7.5;
    mine.rubricGrades =
      (await only())?.criteria.map(({ id, points }) => ({ criterionId: id, levelId: null, points })) ?? [];
    connect();
    expect(await left()).toEqual([0, 0]);
    work.work.maxPoints = null;
    connect();
    await validate(code);
    // Sin nota y con la rúbrica ya igual en Classroom, no hay nada que poner: queda el comentario.
    expect(await left()).toEqual([0, 0]);
    expect((await only())?.phase).toBe('ready');
  });
});

describe('markPassed', () => {
  it('marks, unmarks and warns if it is validated again', async () => {
    const [code = ''] = codes;
    await validate(code);
    const version = (await only())?.version ?? '';
    expect(await markPassed(deps, request, code, version)).toBe(true);
    expect(await only()).toMatchObject({ state: 'pending', sendable: { comment: 'passed' } });
    later();
    await reopenWork(deps, request, code);
    expect((await page()).works).toEqual([]);
    await validate(code, { comment: 'Mejor' });
    expect((await only())?.state).toBe('changed');
    // Lo copiado antes ya no es lo validado.
    expect(await markPassed(deps, request, code, version)).toBe(false);
    expect((await only())?.state).toBe('changed');
    expect(await unmarkPassed(deps, request, code)).toBe(true);
    expect((await only())?.state).toBe('pending');
  });

  it('never marks what is not validated or does not exist', async () => {
    const [code = ''] = codes;
    expect(await markPassed(deps, request, code, now.toISOString())).toBe(false);
    expect(await markPassed(deps, request, 'T01-A99', now.toISOString())).toBeNull();
    expect(await unmarkPassed(deps, request, 'T01-A99')).toBe(false);
  });

  it('keeps no name on disk', async () => {
    const [code = ''] = codes;
    await validate(code);
    await markPassed(deps, request, code, now.toISOString());
    const saved = await readFile(join(root, '_no-compartir', 'correcciones', 'T01.json'), 'utf8');
    for (const { fullName } of course.students) expect(saved).not.toContain(fullName);
  });
});

describe('no puedo ver lo de otro', () => {
  it('another teacher neither sees nor marks anything', async () => {
    const [code = ''] = codes;
    await validate(code);
    const version = now.toISOString();
    const other = teachers[1]?.id ?? '';
    const stranger = { ...request, accessToken: other, owner: other };
    const attempts = [
      () => loadHandoverPage(deps, stranger),
      () => markPassed(deps, stranger, code, version),
      () => unmarkPassed(deps, stranger, code),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toMatchObject({ code: 'not_found' });
    const colleague = { ...request, owner: 'otra-cuenta' };
    expect((await loadHandoverPage(deps, colleague)).works).toEqual([]);
    expect(await markPassed(deps, colleague, code, version)).toBeNull();
    expect(await unmarkPassed(deps, colleague, code)).toBe(false);
    expect((await only())?.state).toBe('pending');
  });
});
