import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { loadHandoverPage, markPassed, unmarkPassed } from './handover';
import { prepareSending, recordNotes, settleDoubt } from './sending';
import { type HandTask, setUpHandTask } from './sending.testing';

let t: HandTask;
let { deps, request, codes, course, work, root, validate, chosen } = {} as HandTask;
const find = async (code: string) => (await loadHandoverPage(deps, request)).works.find((w) => w.code === code);
const note = async (code: string, state: 'published' | 'doubt' = 'published') => {
  const [shipment] = (await prepareSending(deps, request, 'comment', await chosen(code))) ?? [];
  return { key: shipment?.key ?? '', version: shipment?.version ?? '', state };
};
/** Como si el docente hubiera puesto esa nota en Classroom. */
async function place(code: string, draftGrade: number, change: object = {}) {
  const name = (await find(code))?.name;
  const student = course.students.find((s) => s.fullName === name);
  Object.assign(work.submissions.find((s) => s.studentId === student?.id) ?? {}, { draftGrade, ...change });
}

beforeEach(async () => {
  t = await setUpHandTask();
  ({ deps, request, codes, course, work, root, validate, chosen } = t);
});
afterEach(() => rm(root, { recursive: true, force: true }));

it('hands over to each one what they have, and only that', async () => {
  const [both = '', grade = '', comment = ''] = codes;
  await validate(both, { grade: '15', comment: 'Bien' });
  await validate(grade, { grade: '12' });
  await validate(comment, { comment: 'No consta tu entrega.' });
  // La nota todavía no está en Classroom.
  expect(await prepareSending(deps, request, 'both', await chosen(both, comment))).toBeNull();
  await place(both, 15);
  await place(grade, 12);
  const all = await chosen(both, grade, comment);
  const sent = async (choice: 'both' | 'comment' | 'grade', some = all) =>
    (await prepareSending(deps, request, choice, some))?.map((s) => [s.comment, s.grade?.grade ?? null]).sort();
  expect(await sent('both')).toEqual(
    [
      ['Bien', 15],
      ['No consta tu entrega.', null],
      [null, 12],
    ].sort(),
  );
  expect(await sent('comment', await chosen(both))).toEqual([['Bien', null]]);
  expect(await sent('grade', await chosen(both))).toEqual([[null, 15]]);
  // Quien no tiene nada de lo elegido no puede estar.
  expect(await sent('grade')).toBeUndefined();
});

it('sends nothing if anything is not what the teacher looked at', async () => {
  const [code = ''] = codes;
  await validate(code, { comment: 'Bien' });
  const before = await chosen(code);
  t.later();
  await validate(code, { comment: 'Otra cosa' });
  expect(await prepareSending(deps, request, 'both', before)).toBeNull();
  expect(await prepareSending(deps, request, 'both', [])).toBeNull();
  const unknown = { code: 'T04-99', version: 'x' };
  expect(await prepareSending(deps, request, 'both', [...(await chosen(code)), unknown])).toBeNull();
  // Ha entregado después de la corrección.
  await place(code, 0, { status: 'turnedIn', turnedInAt: new Date(t.now().getTime() + 60_000) });
  expect(await prepareSending(deps, request, 'both', await chosen(code))).toBeNull();
});

it('a published comment does not go out again, and is noted without names', async () => {
  const [code = '', other = ''] = codes;
  await validate(code, { comment: 'Bien' });
  await validate(other, { comment: 'Bien' });
  const done = await note(code);
  expect(await recordNotes(deps, request, [done, { ...done, key: 'a/b/c' }])).toEqual([done.key]);
  expect(await find(code)).toMatchObject({ state: 'sent', sendable: { comment: 'sent' } });
  expect(await find(other)).toMatchObject({ state: 'pending', sendable: { comment: 'ready' } });
  expect(await prepareSending(deps, request, 'both', await chosen(code))).toBeNull();
  const saved = await readFile(join(root, '_no-compartir', 'correcciones', 'T01.json'), 'utf8');
  for (const { fullName } of course.students) expect(saved).not.toContain(fullName);

  // Otro comentario, sí. Y si se cambió mientras salía el anterior, el nuevo sigue pendiente.
  t.later();
  await validate(code, { comment: 'Otro' });
  expect((await find(code))?.sendable.comment).toBe('ready');
  await recordNotes(deps, request, [done]);
  expect((await find(code))?.sendable.comment).toBe('ready');
});

it('a comment the teacher took by hand does not go out again', async () => {
  const [code = ''] = codes;
  await validate(code, { grade: '15', comment: 'Bien' });
  await place(code, 15);
  const mine = await chosen(code);
  await markPassed(deps, request, code, mine[0]?.version ?? '');
  expect(await find(code)).toMatchObject({ state: 'pending', sendable: { comment: 'passed' } });
  // La nota sí se puede devolver, pero sin el comentario.
  expect(await prepareSending(deps, request, 'both', mine)).toMatchObject([{ comment: null, grade: { grade: 15 } }]);
  expect(await prepareSending(deps, request, 'comment', mine)).toBeNull();
  // Con la nota devuelta, ya está todo.
  await place(code, 15, { status: 'returned', assignedGrade: 15 });
  expect((await find(code))?.state).toBe('sent');
  await place(code, 15, { status: 'missing', assignedGrade: null });
  await unmarkPassed(deps, request, code);
  expect(await prepareSending(deps, request, 'comment', mine)).toMatchObject([{ comment: 'Bien' }]);
  // Otro comentario es otra cosa: ese sí sale.
  await markPassed(deps, request, code, mine[0]?.version ?? '');
  t.later();
  await validate(code, { grade: '15', comment: 'Otro' });
  expect(await prepareSending(deps, request, 'comment', await chosen(code))).toMatchObject([{ comment: 'Otro' }]);
});

it('with a doubt it waits for the teacher', async () => {
  const [code = ''] = codes;
  await validate(code, { comment: 'Bien' });
  const doubt = await note(code, 'doubt');
  expect(await settleDoubt(deps, request, code, true)).toBe(false);
  await recordNotes(deps, request, [doubt]);
  expect((await find(code))?.sendable.comment).toBe('doubt');
  expect(await prepareSending(deps, request, 'both', await chosen(code))).toBeNull();
  expect(await settleDoubt(deps, request, code, false)).toBe(true);
  expect((await find(code))?.sendable.comment).toBe('ready');
  await recordNotes(deps, request, [doubt]);
  expect(await settleDoubt(deps, request, code, true)).toBe(true);
  expect((await find(code))?.sendable.comment).toBe('sent');
  expect(await settleDoubt(deps, request, 'T04-99', true)).toBe(false);
});

it('what is already returned is not returned again', async () => {
  const [code = ''] = codes;
  await validate(code, { grade: '15' });
  await place(code, 15, { status: 'returned', assignedGrade: 15 });
  expect(await find(code)).toMatchObject({ state: 'sent', sendable: { grade: 'returned' } });
  expect(await prepareSending(deps, request, 'both', await chosen(code))).toBeNull();
});

it('nothing of what is not mine', async () => {
  const [code = ''] = codes;
  await validate(code, { comment: 'Bien' });
  const mine = await chosen(code);
  const done = await note(code);
  const stranger = { ...request, accessToken: 'otro', owner: 'otro' };
  await expect(prepareSending(deps, stranger, 'both', mine)).rejects.toThrow();
  await expect(recordNotes(deps, stranger, [done])).rejects.toThrow();
  await expect(settleDoubt(deps, stranger, code, true)).rejects.toThrow();
  expect((await find(code))?.sendable.comment).toBe('ready');
});
