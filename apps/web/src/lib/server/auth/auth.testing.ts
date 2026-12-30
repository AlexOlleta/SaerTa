// Dependencias inventadas para los tests del flujo de login (sin red ni Google).
import { InMemorySessionStore } from '@saerta/data';
import type { AuthDeps } from './deps';

export const NOW = new Date('2026-10-01T08:00:00Z');
export const ORIGIN = 'http://localhost:4173';

export const config = {
  clientId: 'client-123.apps.googleusercontent.test',
  clientSecret: 'secreto-falso',
  allowedDomain: 'centro.test',
};

export function claimsFor(overrides: Record<string, unknown> = {}) {
  return {
    iss: 'https://accounts.google.com',
    aud: config.clientId,
    sub: '1000001',
    exp: NOW.getTime() / 1000 + 3600,
    email: 'docente.prueba@centro.test',
    email_verified: true,
    hd: 'centro.test',
    nonce: 'nonce-1',
    name: 'Docente Prueba',
    ...overrides,
  };
}

export function createDeps(claims: unknown = claimsFor()) {
  const calls = { exchange: 0, verify: 0 };
  const sessions = new InMemorySessionStore();
  const deps: AuthDeps = {
    config,
    sessions,
    now: () => NOW,
    exchangeCode: async (_redirectUri, { code, codeVerifier }) => {
      calls.exchange++;
      if (code !== 'codigo-bueno' || codeVerifier !== 'verificador-1') throw new Error('bad code');
      return 'id-token';
    },
    verifyIdToken: async (token) => {
      calls.verify++;
      if (token !== 'id-token') throw new Error('bad token');
      return claims as Record<string, unknown>;
    },
  };
  return { deps, sessions, calls };
}
