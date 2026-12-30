import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { type Correction, givenName } from '@saerta/domain';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { savedInTask } from './comments';
import { loadHandoverPage } from './handover';
import { loadReview } from './review';
import { prepareSending, recordNotes } from './sending';
import { type HandTask, setUpHandTask } from './sending.testing';
import { validateTogether } from './together';

// El nombre del alumno en su comentario: se ve y se envía, pero en disco va una marca (ADR 0009).
let t: HandTask;
const work = async (code: string) =>
  (await loadHandoverPage(t.deps, t.request)).works.find((w) => w.code === code) ?? null;
const saved = () => readFile(join(t.root, '_no-compartir', 'correcciones', 'T01.json'), 'utf8');
async function nameOf(code: string): Promise<string> {
  const review = await loadReview(t.deps, t.request, code);
  const student = t.course.students.find((s) => s.fullName === review?.name);
  if (!student || !review?.given) throw new Error('sin alumno');
  expect(review.given).toBe(givenName(student));
  return review.given;
}
async function send(code: string): Promise<string | null | undefined> {
  const [shipment] = (await prepareSending(t.deps, t.request, 'comment', await t.chosen(code))) ?? [];
  if (shipment)
    await recordNotes(t.deps, t.request, [{ key: shipment.key, version: shipment.version, state: 'published' }]);
  return shipment?.comment;
}

beforeEach(async () => {
  t = await setUpHandTask();
});
afterEach(() => rm(t.root, { recursive: true, force: true }));

it('is seen and sent, and never written to disk', async () => {
  const [code = ''] = t.codes;
  const name = await nameOf(code);
  const comment = `${name}, buen trabajo.`;
  await t.validate(code, { comment });
  expect((await loadReview(t.deps, t.request, code))?.validation?.comment).toBe(comment);
  expect((await work(code))?.comment).toBe(comment);
  expect(await send(code)).toBe(comment);
  expect(await saved()).toContain('[nombre], buen trabajo.');
  expect(await saved()).not.toContain(comment);
  const { comments } = await savedInTask(t.deps, t.request);
  expect([...comments.values()]).toEqual([{ text: '[nombre], buen trabajo.', state: 'sent' }]);
});

it('the same comment does not go out twice, not even if it was saved with the name', async () => {
  const [code = ''] = t.codes;
  const comment = `Bien, ${await nameOf(code)}`;
  await t.validate(code, { comment });
  await send(code);
  // Como se guardaba antes de la marca.
  const task = await t.deps.store.find(t.request);
  const id = (await work(code))?.submissionId ?? '';
  if (!task) throw new Error('sin tarea');
  await t.deps.corrections.change(task, [id], (current: Correction) => ({
    ...current,
    published: current.published && { ...current.published, comment },
  }));
  t.later();
  await t.validate(code, { comment });
  expect((await work(code))?.sendable.comment).toBe('sent');
  expect(await saved()).not.toContain(comment);
});

it('one comment for several says the name of each one', async () => {
  const codes = t.codes.slice(0, 3);
  await validateTogether(t.deps, t.request, { codes, grade: '', comment: '[nombre], no consta tu entrega.' });
  for (const code of codes) expect((await work(code))?.comment).toBe(`${await nameOf(code)}, no consta tu entrega.`);
});
