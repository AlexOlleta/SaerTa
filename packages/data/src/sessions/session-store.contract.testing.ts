// Batería común para toda implementación de SessionStore.
import { describe, expect, it } from 'vitest';
import { hashSessionToken, type SessionRecord, type SessionStore } from './session-store';

const t0 = new Date('2026-10-01T08:00:00Z');

export const docenteA: SessionRecord = {
  userId: '1000001',
  email: 'docente.a@centro.test',
  name: 'Docente A',
  createdAt: t0,
  lastSeenAt: t0,
};
export const docenteB: SessionRecord = { ...docenteA, userId: '1000002', email: 'docente.b@centro.test', name: null };

export function sessionStoreContract(name: string, createStore: () => SessionStore): void {
  describe(`${name} (contrato de SessionStore)`, () => {
    it('creates a session and returns an unguessable token', async () => {
      const store = createStore();
      const token = await store.create(docenteA);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(await store.get(token)).toEqual(docenteA);
    });

    it('returns null for unknown or empty tokens', async () => {
      const store = createStore();
      await store.create(docenteA);
      expect(await store.get('desconocido')).toBeNull();
      expect(await store.get('')).toBeNull();
    });

    it('no puedo ver lo de otro: each token only opens its own session', async () => {
      const store = createStore();
      const tokenA = await store.create(docenteA);
      const tokenB = await store.create(docenteB);
      expect(tokenA).not.toBe(tokenB);
      expect(await store.get(tokenA)).toEqual(docenteA);
      expect(await store.get(tokenB)).toEqual(docenteB);
    });

    it('stores only a hash: the stored key does not open the session', async () => {
      const store = createStore();
      const token = await store.create(docenteA);
      expect(await store.get(await hashSessionToken(token))).toBeNull();
    });

    it('updates the last activity of only that session', async () => {
      const store = createStore();
      const tokenA = await store.create(docenteA);
      const tokenB = await store.create(docenteB);
      const later = new Date(t0.getTime() + 600_000);
      await store.touch(tokenA, later);
      expect((await store.get(tokenA))?.lastSeenAt).toEqual(later);
      expect((await store.get(tokenB))?.lastSeenAt).toEqual(t0);
    });

    it('deletes only that session', async () => {
      const store = createStore();
      const tokenA = await store.create(docenteA);
      const tokenB = await store.create(docenteB);
      await store.delete(tokenA);
      expect(await store.get(tokenA)).toBeNull();
      expect(await store.get(tokenB)).toEqual(docenteB);
    });

    it('ignores touch and delete of unknown tokens', async () => {
      const store = createStore();
      await expect(store.touch('desconocido', t0)).resolves.toBeUndefined();
      await expect(store.delete('desconocido')).resolves.toBeUndefined();
    });

    it('does not let callers change stored data through returned objects', async () => {
      const store = createStore();
      const record = { ...docenteA, lastSeenAt: new Date(t0) };
      const token = await store.create(record);
      record.email = 'cambiado@centro.test';
      record.lastSeenAt.setTime(0);
      const read = await store.get(token);
      if (read) {
        read.userId = 'otro';
        read.email = 'otro@centro.test';
        read.createdAt.setTime(0);
      }
      expect(await store.get(token)).toEqual(docenteA);
    });
  });
}
