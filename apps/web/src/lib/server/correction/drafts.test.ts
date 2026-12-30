import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { loadHandoverPage } from './handover';
import { reopenWork } from './review';
import { reactivateSchedule, scheduleSending, standingItems } from './schedule';
import { prepareSending } from './sending';
import { type HandTask, setUpHandTask } from './sending.testing';

// Notas en borrador puestas en Classroom (ADR 0013).
const ID = '3f0d3c0e-6c0f-4b5e-9d43-0c1f6b0a7a11';
const RUBRIC = [
  { criterionId: 'contenido', levelId: 'c4', points: 4 },
  { criterionId: 'ortografia', levelId: 'r1', points: null },
  { criterionId: 'quitado', levelId: 'x', points: 1 },
];
let t: HandTask;
const page = () => loadHandoverPage(t.deps, t.request);
const sub = (i: number) => t.work.submissions[i] as HandTask['work']['submissions'][number];
const place = (i: number, change: object) => Object.assign(sub(i), change);
const chosen = async () => (await page()).drafts.map(({ code, version }) => ({ code, version }));

beforeEach(async () => {
  t = await setUpHandTask();
});
afterEach(() => rm(t.root, { recursive: true, force: true }));

it('shows what Classroom has, apart from what is validated here', async () => {
  place(0, { draftGrade: 14, rubricGrades: RUBRIC });
  place(1, { draftGrade: 9, status: 'returned', assignedGrade: 9 });
  const { works, drafts, extension, byHand } = await page();
  expect({ works, extension, byHand }).toEqual({ works: [], extension: [], byHand: [] });
  expect(drafts).toHaveLength(2);
  // Lo ya devuelto se sigue viendo, y no se puede volver a enviar.
  const sent = drafts.find((d) => d.phase === 'done');
  expect(sent).toMatchObject({ grade: 9, status: 'same', ships: { both: { ok: false, reason: 'nothing' } } });
  const draft = drafts.find((d) => d.phase === 'ready');
  expect(draft).toMatchObject({
    grade: 14,
    comment: '',
    turnedIn: false,
    ships: { both: { ok: true, grade: true } },
    phase: 'ready',
  });
  expect(draft?.criteria.map((c) => [c.id, c.points])).toEqual([
    ['contenido', 4],
    ['ortografia', 1],
  ]);
});

it('returned without a grade is not shown', async () => {
  place(0, { draftGrade: null, status: 'returned', assignedGrade: null });
  expect((await page()).drafts).toEqual([]);
});

it('hands over grade and rubric, never a comment', async () => {
  place(0, { draftGrade: 14, rubricGrades: RUBRIC });
  expect(await prepareSending(t.deps, t.request, 'both', await chosen())).toMatchObject([
    { comment: null, turnedIn: false, grade: { grade: 14, maxPoints: 20, criteria: [{ points: 4 }, { points: 1 }] } },
  ]);
  expect(await prepareSending(t.deps, t.request, 'comment', await chosen())).toBeNull();
});

it('nothing goes out if Classroom changes after the review', async () => {
  const first = { draftGrade: 14, rubricGrades: RUBRIC, status: 'missing', turnedInAt: null };
  place(0, first);
  const seen = await chosen();
  for (const change of [
    { draftGrade: 15 },
    { rubricGrades: [] },
    { status: 'turnedIn', turnedInAt: t.now() },
    { status: 'returned', assignedGrade: 14 },
  ]) {
    place(0, { ...first, assignedGrade: null, ...change });
    expect(await prepareSending(t.deps, t.request, 'both', seen)).toBeNull();
  }
  place(0, { ...first, assignedGrade: null });
  expect(await prepareSending(t.deps, t.request, 'both', seen)).toHaveLength(1);
});

it('a grade older than the last work is shown but cannot be returned', async () => {
  place(0, { draftGrade: 14, status: 'turnedIn', draftedAt: new Date(0), turnedInAt: new Date(1) });
  expect((await page()).drafts).toMatchObject([
    { resubmitted: true, phase: 'check', ships: { both: { reason: 'resubmitted' } } },
  ]);
  expect(await prepareSending(t.deps, t.request, 'both', await chosen())).toBeNull();
});

it('once validated here, the validated grade rules', async () => {
  place(0, { draftGrade: 14 });
  const [draft] = (await page()).drafts;
  await t.validate(draft?.code ?? '', { grade: '16' });
  const { works, drafts } = await page();
  expect(drafts).toEqual([]);
  expect(works).toMatchObject([{ grade: 16, gradeMatch: 'different', ships: { grade: { ok: false } } }]);
  await reopenWork(t.deps, t.request, draft?.code ?? '');
  expect((await page()).drafts).toMatchObject([{ grade: 14 }]);
});

it('can be scheduled; validating it here takes it out, and the hour gives no grade away', async () => {
  place(0, { draftGrade: 14 });
  place(1, { draftGrade: 9 });
  const some = await chosen();
  const at = new Date(t.now().getTime() + 3_600_000);
  expect(await scheduleSending(t.deps, t.request, 'both', some, at, ID)).toMatchObject({ works: [{}, {}] });
  expect((await page()).schedule?.codes).toHaveLength(2);
  expect(await reactivateSchedule(t.deps, t.request)).toMatchObject({ id: ID, works: [{}, {}] });
  const standing = await standingItems(t.deps.corrections, ID);
  expect(standing).toHaveLength(2);
  for (const { version } of standing ?? []) expect(version).toMatch(/^classroom-[0-9a-f]{64}$/);
  await t.validate(some[0]?.code ?? '', { grade: '14' });
  expect(await standingItems(t.deps.corrections, ID)).toHaveLength(1);
});

it('no puedo ver lo de otro', async () => {
  place(0, { draftGrade: 14 });
  const seen = await chosen();
  const other = { ...t.request, accessToken: 'otro', owner: 'otro' };
  await expect(loadHandoverPage(t.deps, other)).rejects.toMatchObject({ code: 'not_found' });
  await expect(prepareSending(t.deps, other, 'both', seen)).rejects.toMatchObject({ code: 'not_found' });
});
