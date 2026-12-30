import type { Shipment } from '@saerta/domain/sending';
import { describe, expect, it } from 'vitest';
import {
  createBatch,
  current,
  finish,
  halt,
  isOutcome,
  type Ledger,
  notes,
  requestStop,
  STUCK_MS,
  snapshot,
} from './batch';

const work = (key: string): Shipment => ({
  key,
  link: '',
  name: `Alumno ${key}`,
  version: 'v',
  turnedIn: true,
  comment: 'Bien',
  grade: null,
});
const batch = () => createBatch([work('a'), work('b'), work('c')], 7);

describe('the batch', () => {
  it('goes one by one and ends', () => {
    let now = batch();
    expect(now).toMatchObject({ running: true, stopping: false, begun: null, tabId: null, appTabId: 7 });
    for (const key of ['a', 'b', 'c']) {
      expect(current(now)?.key).toBe(key);
      now = finish({ ...now, begun: 5 }, 'sent', true);
      expect(now.begun).toBeNull();
    }
    expect(now.running).toBe(false);
    expect(current(now)).toBeNull();
    expect(now.results).toHaveLength(3);
    expect(now.results[0]).toEqual({ key: 'a', name: 'Alumno a', outcome: 'sent', comment: true });
    expect(finish(now, 'sent', true)).toBe(now);
  });

  it('skips one student, but stops at any doubt', () => {
    for (const skip of ['changed', 'draft', 'selected', 'row', 'dialog', 'returned', 'resubmitted'] as const)
      expect(current(finish(batch(), skip, false))?.key).toBe('b');
    for (const stop of ['page', 'moved', 'comment-doubt', 'return-doubt', 'stopped'] as const)
      expect(finish(batch(), stop, false)).toMatchObject({ running: false, results: [{ outcome: stop }] });
  });

  it('stopping lets the one in progress finish, unless it is stuck', () => {
    expect(requestStop(batch(), 10).running).toBe(false);
    const busy = requestStop({ ...batch(), begun: 10 }, 10 + STUCK_MS);
    expect(busy).toMatchObject({ running: true, stopping: true, begun: 10 });
    expect(finish(busy, 'sent', true)).toMatchObject({ running: false, results: [{ key: 'a' }] });
    expect(requestStop({ ...batch(), begun: 10 }, 11 + STUCK_MS)).toMatchObject({ running: false, begun: null });
    expect(current(halt(batch()))).toBeNull();
  });

  it('only known outcomes', () => {
    for (const ok of ['sent', 'draft', 'page', 'stopped']) expect(isOutcome(ok)).toBe(true);
    for (const bad of ['otro', '', null, undefined]) expect(isOutcome(bad)).toBe(false);
  });
});

describe('what the app is told', () => {
  const ledger: Ledger = {
    a: { version: 'v1', state: 'started' },
    b: { version: 'v2', state: 'published' },
    c: { version: 'v3', state: 'doubt' },
  };
  const [doubtA, b, c] = [
    { key: 'a', version: 'v1', state: 'doubt' },
    { key: 'b', version: 'v2', state: 'published' },
    { key: 'c', version: 'v3', state: 'doubt' },
  ];

  it('a comment left halfway is a doubt, except while it is being sent', () => {
    expect(notes(ledger, null)).toEqual([doubtA, b, c]);
    expect(notes(ledger, batch())).toEqual([doubtA, b, c]);
    expect(notes(ledger, { ...batch(), begun: 5 })).toEqual([b, c]);
    expect(notes(ledger, halt({ ...batch(), begun: 5 }))).toEqual([doubtA, b, c]);
  });

  it('says which task it is', () => {
    const one = createBatch([work('clase/tarea/alumno')], 7);
    expect(snapshot(one, {}).task).toBe('clase/tarea');
  });

  it('with and without a batch', () => {
    expect(snapshot(null, {})).toEqual({
      task: null,
      running: false,
      stopping: false,
      total: 0,
      results: [],
      notes: [],
    });
    const some = finish({ ...batch(), stopping: false }, 'draft', false);
    expect(snapshot(some, {})).toMatchObject({ running: true, total: 3, results: [{ outcome: 'draft' }] });
    expect(snapshot({ ...some, stopping: true }, {}).stopping).toBe(true);
  });
});
