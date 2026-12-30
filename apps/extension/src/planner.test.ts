import type { Shipment } from '@saerta/domain/sending';
import { beforeEach, expect, it, vi } from 'vitest';
import { LATE_MS, plan, plannedIds, runDue, unplan } from './planner';
import { begin, status } from './sender';

type Area = Record<string, unknown>;
let session: Area;
let local: Area;
let opened: string[];
let alarm: number | null;
let app: () => Response | Promise<Response>;
let asked: string[];
const area = (read: () => Area) => ({
  get: async (key: string) => (key in read() ? { [key]: structuredClone(read()[key]) } : {}),
  set: async (items: Area) => void Object.assign(read(), structuredClone(items)),
});
const work = (student: string): Shipment => ({
  key: `Yw/YQ/${student}`,
  link: `https://classroom.google.com/c/Yw/a/YQ/submissions/by-status/and-sort-last-name/student/${student}`,
  name: `Alumno ${student}`,
  version: `v-${student}`,
  turnedIn: false,
  comment: 'Texto privado',
  grade: null,
});
const [a, b] = [work('AA'), work('BB')];
const ID = '0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b11';
const OTHER = '0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b12';
const PAGE = '/clases/c/tareas/t/devolucion';
const AT = Date.parse('2026-10-20T08:00:00.000Z');
const planned = (id = ID, works = [a, b], at = AT) => ({ id, at: new Date(at).toISOString(), works });
const standing = (...works: Shipment[]) =>
  Response.json({ standing: works.map(({ key, version }) => ({ key, version })) });
const APP = 'http://localhost:5174';

beforeEach(() => {
  [session, local, opened, alarm, asked] = [{}, {}, [], null, []];
  app = () => standing(a, b);
  vi.stubGlobal('APP_ORIGIN', APP);
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return app();
  });
  vi.stubGlobal('chrome', {
    storage: { session: area(() => session), local: area(() => local) },
    alarms: {
      create: async (_name: string, { when }: { when: number }) => {
        alarm = when;
      },
      clear: async () => {
        alarm = null;
      },
    },
    tabs: {
      create: async ({ url }: { url: string }) => {
        opened.push(url);
        return { id: 50 };
      },
      sendMessage: async () => {},
    },
  });
});

it('waits for its time, asks the app and starts', async () => {
  expect(await plan(planned(), PAGE, 7)).toEqual({ ok: true });
  expect(alarm).toBe(AT);
  expect(await plannedIds()).toEqual([ID]);
  // En el disco, ni nombres ni textos ni entregas.
  expect(JSON.stringify(local)).not.toMatch(/Alumno|privado|Yw/);
  await runDue(AT - 1);
  expect(opened).toEqual([]);
  await runDue(AT);
  expect(asked).toEqual([`${APP}/programado/${ID}`]);
  expect(opened).toEqual([a.link]);
  expect(await status()).toMatchObject({ running: true, total: 2 });
  expect(await plannedIds()).toEqual([]);
  expect(alarm).toBeNull();
  expect(JSON.stringify(session[`works-${ID}`])).toBe('null');
});

it('sends only what still stands', async () => {
  app = () => standing(b);
  await plan(planned(), PAGE, 7);
  await runDue(AT);
  expect(opened).toEqual([b.link]);
  expect((await status()).total).toBe(1);
});

it('does nothing if it was cancelled or nothing is left', async () => {
  for (const answer of [() => new Response('{}', { status: 404 }), () => standing()]) {
    app = answer;
    await plan(planned(), PAGE, 7);
    await runDue(AT);
  }
  expect(opened).toEqual([]);
  expect((await status()).total).toBe(0);
});

it('asks the teacher if it is late, Chrome was closed or the app does not answer', async () => {
  await plan(planned(), PAGE, 7);
  await runDue(AT + LATE_MS + 1);
  await plan(planned(), PAGE, 7);
  session = {};
  expect(await plannedIds()).toEqual([]);
  await runDue(AT);
  for (const answer of [
    () => Promise.reject(new Error()),
    () => new Response('', { status: 500 }),
    () => Response.json({}),
  ]) {
    app = answer;
    await plan(planned(), PAGE, 7);
    await runDue(AT);
  }
  expect(opened).toEqual(Array(5).fill(APP + PAGE));
  expect((await status()).running).toBe(false);
  expect(await plannedIds()).toEqual([]);
});

it('still goes out just within the margin', async () => {
  await plan(planned(), PAGE, 7);
  await runDue(AT + LATE_MS);
  expect(opened).toEqual([a.link]);
});

it('waits for another one in progress', async () => {
  await begin([b], 7);
  opened = [];
  await plan(planned(), PAGE, 7);
  await runDue(AT);
  expect(opened).toEqual([]);
  expect(await plannedIds()).toEqual([ID]);
  expect(alarm).toBe(AT + 60_000);
});

it('one for each page, and it can be cancelled', async () => {
  await plan(planned(), PAGE, 7);
  await plan(planned(OTHER, [b], AT + 5), PAGE, 7);
  expect(await plannedIds()).toEqual([OTHER]);
  await plan(planned(ID, [a], AT + 9), '/clases/c/tareas/otra/devolucion', 7);
  expect(await plannedIds()).toEqual([OTHER, ID]);
  expect(alarm).toBe(AT + 5);
  expect(await unplan(PAGE)).toBeNull();
  expect(await plannedIds()).toEqual([ID]);
  expect(alarm).toBe(AT + 9);
});

it('rejects anything odd', async () => {
  expect(await plan({ ...planned(), id: 'x' }, PAGE, 7)).toEqual({ ok: false });
  expect(await plan(planned(ID, []), PAGE, 7)).toEqual({ ok: false });
  for (const page of [undefined, '//x.test/devolucion', '/clases/c/tareas/t', `/x${PAGE}`, `${PAGE}?a`])
    expect(await plan(planned(), page, 7)).toEqual({ ok: false });
  expect(alarm).toBeNull();
});
