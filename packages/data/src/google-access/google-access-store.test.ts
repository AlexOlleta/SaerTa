import { describe, expect, it } from 'vitest';
import { GoogleAccessStore } from './google-access-store';

const t0 = new Date('2026-10-01T08:00:00Z');
const at = (seconds: number) => new Date(t0.getTime() + seconds * 1000);
const access = (accessToken: string, seconds = 3600) => ({ accessToken, expiresAt: at(seconds) });

describe('GoogleAccessStore', () => {
  it('no puedo ver lo de otro: each session only gets its own token', async () => {
    const store = new GoogleAccessStore();
    await store.set('sesion-a', access('token-a'), t0);
    await store.set('sesion-b', access('token-b'), t0);
    expect(await store.get('sesion-a', t0)).toBe('token-a');
    expect(await store.get('sesion-b', t0)).toBe('token-b');
    expect(await store.get('sesion-c', t0)).toBeNull();
  });

  it('forgets a token one minute before it expires', async () => {
    const store = new GoogleAccessStore();
    await store.set('s', access('token'), t0);
    expect(await store.get('s', at(3539))).toBe('token');
    expect(await store.get('s', at(3540))).toBeNull();
    expect(store.size).toBe(0);
  });

  it('knows whether the token can read Drive', async () => {
    const store = new GoogleAccessStore();
    await store.set('sin', access('a'), t0);
    await store.set('con', { ...access('b'), drive: true }, t0);
    expect(await store.canReadDrive('sin', t0)).toBe(false);
    expect(await store.canReadDrive('con', t0)).toBe(true);
    expect(await store.canReadDrive('con', at(3600))).toBe(false);
  });

  it('forgets a deleted session and purges expired ones when saving another', async () => {
    const store = new GoogleAccessStore();
    await store.set('a', access('a', 10), t0);
    await store.set('b', access('b'), at(20));
    expect(store.size).toBe(1);
    await store.delete('b');
    expect(await store.get('b', t0)).toBeNull();
  });
});
