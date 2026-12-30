import type { Shipment } from '@saerta/domain/sending';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { begin, forget, fromClassroom, status, stop, tabClosed } from './sender';

// Un Chrome de mentira: lo de `session` se pierde al cerrarlo; lo de `local`, no.
type Area = Record<string, unknown>;
let session: Area;
let local: Area;
let told: { type: string; running: boolean }[];
const area = (read: () => Area) => ({
  get: async (key: string) => (key in read() ? { [key]: structuredClone(read()[key]) } : {}),
  set: async (items: Area) => void Object.assign(read(), structuredClone(items)),
});
const TAB = 50;
const APP = 7;
const work = (student: string): Shipment => ({
  key: `Yw/YQ/${student}`,
  link: `https://classroom.google.com/c/Yw/a/YQ/submissions/by-status/and-sort-last-name/student/${student}`,
  name: `Alumno ${student}`,
  version: `v-${student}`,
  turnedIn: true,
  comment: 'Texto privado',
  grade: { criteria: [], grade: 7, maxPoints: 10 },
});
const [a, b] = [work('AA'), work('BB')];
const ask = (type: string, { key } = a, more: object = {}, tab = TAB) => fromClassroom({ type, key, ...more }, tab);

beforeEach(() => {
  [session, local, told] = [{}, {}, []];
  vi.stubGlobal('chrome', {
    storage: { session: area(() => session), local: area(() => local) },
    tabs: {
      create: async () => ({ id: TAB }),
      sendMessage: async (_tab: number, message: (typeof told)[number]) => void told.push(message),
    },
  });
});

it('sends one after another and tells the app', async () => {
  expect(await begin([a, b], APP)).toEqual({ ok: true });
  expect(await ask('turn')).toEqual({ at: 1, total: 2, work: a, published: false });
  expect(await ask('may-publish')).toBe(true);
  expect((await status()).notes).toEqual([]);
  await ask('published');
  expect(await ask('may-return')).toBe(true);
  expect(await ask('result', a, { outcome: 'sent' })).toEqual({ at: 1, total: 2, next: b.link });
  expect(await status()).toMatchObject({
    running: true,
    results: [{ key: a.key, outcome: 'sent', comment: true }],
    notes: [{ key: a.key, version: 'v-AA', state: 'published' }],
  });
  await ask('turn', b);
  expect(await ask('result', b, { outcome: 'changed' })).toMatchObject({ next: null });
  expect(await status()).toMatchObject({ running: false, results: [{}, { outcome: 'changed', comment: false }] });
  expect(told.at(-1)).toMatchObject({ type: 'status', running: false });
  // En el disco, ni nombres ni textos.
  expect(JSON.stringify(local)).not.toMatch(/Alumno|privado/);
});

describe('a comment is never pressed twice', () => {
  it('nor in the same visit', async () => {
    await begin([a], APP);
    expect(await ask('may-publish')).toBe(false);
    await ask('turn');
    expect(await ask('may-publish')).toBe(true);
    expect(await ask('may-publish')).toBe(false);
  });

  it('nor after reloading halfway: it is a doubt and everything stops', async () => {
    await begin([a, b], APP);
    await ask('turn');
    await ask('may-publish');
    expect(await ask('turn')).toBeNull();
    expect(await status()).toMatchObject({
      running: false,
      results: [{ outcome: 'comment-doubt' }],
      notes: [{ key: a.key, state: 'doubt' }],
    });
  });

  it('nor after closing Chrome, until the app has noted it', async () => {
    await begin([a], APP);
    await ask('turn');
    await ask('may-publish');
    session = {};
    expect(await status()).toMatchObject({ running: false, notes: [{ key: a.key, state: 'doubt' }] });
    expect(await begin([a], APP)).toEqual({ ok: false });
    await forget('otra cosa');
    await forget([b.key]);
    expect(await begin([b, a], APP)).toEqual({ ok: false });
    await forget([a.key]);
    expect(await begin([a], APP)).toEqual({ ok: true });
  });

  it('if it did go out, only the return is left', async () => {
    await begin([a], APP);
    await ask('turn');
    await ask('may-publish');
    await ask('published');
    expect(await ask('turn')).toMatchObject({ work: { comment: null, grade: a.grade }, published: true });
  });

  it('nor if the page could not tell', async () => {
    await begin([a, b], APP);
    await ask('turn');
    await ask('may-publish');
    expect(await ask('result', a, { outcome: 'comment-doubt' })).toMatchObject({ next: null });
    expect((await status()).notes).toEqual([{ key: a.key, version: 'v-AA', state: 'doubt' }]);
  });
});

it('only listens to its own tab and its own student', async () => {
  await begin([a, b], APP);
  expect(await ask('turn', a, {}, 99)).toBeNull();
  await ask('turn');
  expect(await ask('may-publish', a, {}, 99)).toBeNull();
  expect(await ask('may-publish', b)).toBeNull();
  expect(await ask('result', a, { outcome: 'inventado' })).toBeNull();
  expect(await ask('otra')).toBeNull();
  expect((await status()).running).toBe(true);
  // Alguien ha llevado la pestaña a otra página.
  expect(await ask('turn', b)).toBeNull();
  expect((await status()).running).toBe(false);
});

it('one batch at a time, and only with valid data', async () => {
  expect(await begin([], APP)).toEqual({ ok: false });
  expect(await begin([{ ...a, link: 'https://x.test/' }], APP)).toEqual({ ok: false });
  expect((await status()).total).toBe(0);
  await begin([a], APP);
  expect(await begin([b], APP)).toEqual({ ok: false });
});

it('stops when asked, or if its tab is closed', async () => {
  expect(await stop()).toBeNull();
  await begin([a, b], APP);
  await ask('turn');
  await stop();
  expect(await status()).toMatchObject({ running: true, stopping: true });
  expect(await ask('result', a, { outcome: 'sent' })).toMatchObject({ next: null });
  expect((await status()).running).toBe(false);

  await begin([b], APP);
  await tabClosed(99);
  expect((await status()).running).toBe(true);
  await tabClosed(TAB);
  expect((await status()).running).toBe(false);
  expect(await ask('turn', b)).toBeNull();
});
