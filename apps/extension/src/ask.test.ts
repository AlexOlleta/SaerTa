import { afterEach, expect, it, vi } from 'vitest';
import { ask, connected } from './ask';

afterEach(() => vi.unstubAllGlobals());

it('gives the answer', async () => {
  vi.stubGlobal('chrome', { runtime: { id: 'a', sendMessage: async (m: object) => ({ ...m, ok: true }) } });
  expect(connected()).toBe(true);
  expect(await ask({ type: 'x' })).toEqual({ type: 'x', ok: true });
});

it('never throws once the extension has been reloaded', async () => {
  const throwing = () => {
    throw new Error('Extension context invalidated.');
  };
  for (const runtime of [{ sendMessage: throwing }, { sendMessage: () => Promise.reject(new Error('x')) }, undefined]) {
    vi.stubGlobal('chrome', { runtime });
    expect(connected()).toBe(false);
    expect(await ask({ type: 'x' })).toBeNull();
  }
});
