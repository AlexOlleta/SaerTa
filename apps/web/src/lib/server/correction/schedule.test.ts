import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { loadHandoverPage, markPassed } from './handover';
import { reopenWork } from './review';
import { cancelSchedule, reactivateSchedule, scheduleSending, standingItems } from './schedule';
import { recordNotes } from './sending';
import { type HandTask, setUpHandTask } from './sending.testing';
import { clearCorrections } from './task';

const ID = '0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b11';
const OTHER = '0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b12';
let t: HandTask;
let one: string;
let two: string;
const inOneHour = () => new Date(t.now().getTime() + 3_600_000);
const plan = async (at = inOneHour(), id = ID) =>
  scheduleSending(t.deps, t.request, 'both', await t.chosen(one, two), at, id);
const shown = async () => (await loadHandoverPage(t.deps, t.request)).schedule;
const standing = (id = ID) => standingItems(t.deps.corrections, id);

beforeEach(async () => {
  t = await setUpHandTask();
  [one = '', two = ''] = t.codes;
  await t.validate(one, { comment: 'Bien' });
  await t.validate(two, { comment: 'Muy bien' });
});
afterEach(() => rm(t.root, { recursive: true, force: true }));

it('is kept without names, and handed over with what was looked at', async () => {
  const at = inOneHour();
  const planned = await plan(at);
  expect(planned).toMatchObject({ id: ID, at: at.toISOString() });
  expect(typeof planned === 'object' && planned.works.map((w) => w.comment).sort()).toEqual(['Bien', 'Muy bien']);
  const schedule = await shown();
  expect(schedule).toMatchObject({ id: ID, at: at.toISOString(), choice: 'both' });
  expect([...(schedule?.codes ?? [])].sort()).toEqual([one, two].sort());
  const saved = await readFile(join(t.root, '_no-compartir', 'correcciones', 'T01.json'), 'utf8');
  for (const { fullName } of t.course.students) expect(saved).not.toContain(fullName);
  // Lo que se contesta sin sesión no dice nada de nadie.
  const answer = await standing();
  expect(answer).toHaveLength(2);
  for (const item of answer ?? []) expect(Object.keys(item)).toEqual(['key', 'version']);
});

it('only at a time to come, and not too far away', async () => {
  expect(await plan(t.now())).toBe('time');
  expect(await plan(new Date('nada'))).toBe('time');
  expect(await plan(new Date(t.now().getTime() + 40 * 86_400_000))).toBe('time');
  expect(await shown()).toBeNull();
});

it('what is validated again, reopened, doubtful or sent drops out', async () => {
  await plan();
  t.later();
  await t.validate(one, { comment: 'Otra cosa' });
  expect((await shown())?.codes).toEqual([two]);
  expect(await standing()).toHaveLength(1);
  const [left] = (await standing()) ?? [];
  await recordNotes(t.deps, t.request, [{ key: left?.key ?? '', version: left?.version ?? '', state: 'doubt' }]);
  expect(await standing()).toEqual([]);
  expect(await shown()).toBeNull();

  await plan(inOneHour(), OTHER);
  // Con una duda por medio no se puede programar: sigue lo anterior, sin nada en pie.
  expect(await standing(OTHER)).toBeNull();
  await reopenWork(t.deps, t.request, one);
  expect(await reactivateSchedule(t.deps, t.request)).toBeNull();
});

it('a comment taken by hand meanwhile drops out, but not a grade on its own', async () => {
  const mark = async () => markPassed(t.deps, t.request, one, (await t.chosen(one))[0]?.version ?? '');
  await plan();
  await mark();
  expect((await shown())?.codes).toEqual([two]);
  expect(await standing()).toHaveLength(1);

  // Marcado antes de programar: lo que se guarda ya va sin comentario.
  await t.validate(one, { grade: '15', comment: 'Bien' });
  const name = (await loadHandoverPage(t.deps, t.request)).works.find((w) => w.code === one)?.name;
  const student = t.course.students.find((s) => s.fullName === name);
  Object.assign(t.work.submissions.find((s) => s.studentId === student?.id) ?? {}, { draftGrade: 15 });
  await mark();
  expect(await plan()).toMatchObject({ works: expect.arrayContaining([expect.objectContaining({ comment: null })]) });
  expect((await shown())?.codes).toHaveLength(2);
  expect(await standing()).toHaveLength(2);
});

it('can be handed over again until its time', async () => {
  const planned = await plan();
  expect(await reactivateSchedule(t.deps, t.request)).toEqual(planned);
  t.later(3_600_000);
  expect(await reactivateSchedule(t.deps, t.request)).toBeNull();
  // Pasada la hora sigue a la vista, para que el docente decida.
  expect((await shown())?.codes).toHaveLength(2);
});

it('is cancelled, replaced, or gone with the corrections', async () => {
  await plan();
  await plan(inOneHour(), OTHER);
  expect(await standing()).toBeNull();
  expect(await standing(OTHER)).toHaveLength(2);
  await cancelSchedule(t.deps, t.request);
  expect(await standing(OTHER)).toBeNull();
  expect(await shown()).toBeNull();
  await plan();
  await clearCorrections(t.deps, t.request);
  expect(await standing()).toBeNull();
});

it('nothing of what is not mine', async () => {
  const chosen = await t.chosen(one);
  await plan();
  const stranger = { ...t.request, accessToken: 'otro', owner: 'otro' };
  await expect(scheduleSending(t.deps, stranger, 'both', chosen, inOneHour(), OTHER)).rejects.toThrow();
  await expect(reactivateSchedule(t.deps, stranger)).rejects.toThrow();
  await expect(cancelSchedule(t.deps, stranger)).rejects.toThrow();
  expect(await standing()).toHaveLength(2);
});
