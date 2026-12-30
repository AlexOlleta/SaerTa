import { InMemorySessionStore, type SessionRecord } from '@saerta/data';
import { describe, expect, it } from 'vitest';
import { NOW } from './auth.testing';
import { isPublicPath, resolveSession } from './session';

const MINUTE = 60_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const record: SessionRecord = {
  userId: '1000001',
  email: 'docente.prueba@centro.test',
  name: 'Docente Prueba',
  createdAt: NOW,
  lastSeenAt: NOW,
};
const user = { id: '1000001', email: 'docente.prueba@centro.test', name: 'Docente Prueba' };

describe('resolveSession', () => {
  it('returns no user and no expiry without a cookie or with an unknown one', async () => {
    const sessions = new InMemorySessionStore();
    expect(await resolveSession(undefined, sessions, NOW)).toEqual({ user: null, expired: false });
    expect(await resolveSession('desconocido', sessions, NOW)).toEqual({ user: null, expired: false });
  });

  it('returns the user of an active session', async () => {
    const sessions = new InMemorySessionStore();
    const token = await sessions.create(record);
    expect(await resolveSession(token, sessions, at(MINUTE))).toEqual({ user, expired: false });
  });

  it('records activity only every 5 minutes', async () => {
    const sessions = new InMemorySessionStore();
    const token = await sessions.create(record);
    await resolveSession(token, sessions, at(4 * MINUTE));
    expect((await sessions.get(token))?.lastSeenAt).toEqual(NOW);
    await resolveSession(token, sessions, at(5 * MINUTE));
    expect((await sessions.get(token))?.lastSeenAt).toEqual(at(5 * MINUTE));
  });

  it('deletes and reports a session idle for 2 h', async () => {
    const sessions = new InMemorySessionStore();
    const token = await sessions.create(record);
    expect(await resolveSession(token, sessions, at(120 * MINUTE))).toEqual({ user: null, expired: true });
    expect(await sessions.get(token)).toBeNull();
  });

  it('deletes and reports a session older than 12 h', async () => {
    const sessions = new InMemorySessionStore();
    const token = await sessions.create({ ...record, lastSeenAt: at(719 * MINUTE) });
    expect(await resolveSession(token, sessions, at(720 * MINUTE))).toEqual({ user: null, expired: true });
  });
});

describe('isPublicPath', () => {
  it('only opens the login page, the auth endpoints, the fake Google and static files', () => {
    for (const path of [
      '/acceso',
      '/demo/google/authorize',
      '/auth/login',
      '/auth/callback',
      '/favicon.svg',
      '/robots.txt',
      '/_app/immutable/x.js',
      '/programado/0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b11',
    ]) {
      expect(isPublicPath(path), path).toBe(true);
    }
    for (const path of [
      '/',
      '/accesos',
      '/acceso/otra',
      '/authx',
      '/clases',
      '/auth',
      '/demo',
      '/demo/google',
      '/demo/otra',
      '/programado',
      '/programado/otra',
      '/programado/0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b11/otra',
      '/x/programado/0b2f7a52-0f0c-4c5e-9a53-6d5c2f0a1b11',
    ]) {
      expect(isPublicPath(path), path).toBe(false);
    }
  });
});
