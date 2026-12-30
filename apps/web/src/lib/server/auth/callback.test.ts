import { describe, expect, it } from 'vitest';
import { claimsFor, createDeps, ORIGIN } from './auth.testing';
import { finishLogin } from './callback';

const flow = { state: 'estado-1', nonce: 'nonce-1', verifier: 'verificador-1' };
const callbackUrl = (params: Record<string, string>) =>
  new URL(`${ORIGIN}/auth/callback?${new URLSearchParams(params).toString()}`);
const good = callbackUrl({ code: 'codigo-bueno', state: 'estado-1' });

describe('finishLogin', () => {
  it('creates a session for a teacher of the school', async () => {
    const { deps, sessions } = createDeps();
    const result = await finishLogin(good, flow, deps);
    expect(result.location).toBe('/');
    expect(result.sessionToken).toBeDefined();
    expect(await sessions.get(result.sessionToken ?? '')).toEqual({
      userId: '1000001',
      email: 'docente.prueba@centro.test',
      name: 'Docente Prueba',
      createdAt: deps.now(),
      lastSeenAt: deps.now(),
    });
  });

  describe('rechazo de otro dominio', () => {
    const others = {
      'another Workspace domain': claimsFor({ hd: 'otro.test', email: 'alguien@otro.test' }),
      'a personal account without hd': claimsFor({ hd: undefined, email: 'alguien@example.com' }),
      'a school hd with a foreign email': claimsFor({ email: 'alguien@otro.test' }),
    };
    for (const [name, claims] of Object.entries(others)) {
      it(`rejects ${name} without creating a session`, async () => {
        const { deps, sessions } = createDeps(claims);
        const result = await finishLogin(good, flow, deps);
        expect(result).toEqual({ location: '/acceso?motivo=dominio' });
        expect(await sessions.get(result.sessionToken ?? '')).toBeNull();
      });
    }
  });

  it('rejects a different, missing or empty state without calling Google', async () => {
    for (const [url, f] of [
      [callbackUrl({ code: 'codigo-bueno', state: 'otro' }), flow],
      [callbackUrl({ code: 'codigo-bueno' }), flow],
      [good, null],
    ] as const) {
      const { deps, calls } = createDeps();
      expect(await finishLogin(url, f, deps)).toEqual({ location: '/acceso?motivo=error' });
      expect(calls.exchange).toBe(0);
    }
  });

  it('rejects when Google returns an error or no code', async () => {
    const { deps, calls } = createDeps();
    const denied = callbackUrl({ error: 'access_denied', state: 'estado-1' });
    expect(await finishLogin(denied, flow, deps)).toEqual({ location: '/acceso?motivo=error' });
    expect(calls.exchange).toBe(0);
  });

  it('rejects when the code exchange or the signature check fails', async () => {
    const { deps } = createDeps();
    const badCode = callbackUrl({ code: 'codigo-malo', state: 'estado-1' });
    expect(await finishLogin(badCode, flow, deps)).toEqual({ location: '/acceso?motivo=error' });

    const { deps: badSignature } = createDeps();
    badSignature.verifyIdToken = async () => {
      throw new Error('firma');
    };
    expect(await finishLogin(good, flow, badSignature)).toEqual({ location: '/acceso?motivo=error' });
  });

  it('rejects a token issued for another login (nonce)', async () => {
    const { deps } = createDeps(claimsFor({ nonce: 'otro-nonce' }));
    expect(await finishLogin(good, flow, deps)).toEqual({ location: '/acceso?motivo=error' });
  });

  it('rejects an unverified email', async () => {
    const { deps } = createDeps(claimsFor({ email_verified: false }));
    expect(await finishLogin(good, flow, deps)).toEqual({ location: '/acceso?motivo=error' });
  });
});
