import { InMemorySessionStore } from '@saerta/data';
import { describe, expect, it } from 'vitest';
import { finishLogin } from '../auth/callback';
import { startLogin } from '../auth/login';
import { createDemo, DEMO_AUTHORIZE_PATH, type Demo } from './demo';

const ORIGIN = 'http://localhost:4174';
const CALLBACK = `${ORIGIN}/auth/callback`;
const NOW = new Date('2026-10-01T08:00:00Z');

async function setup() {
  const sessions = new InMemorySessionStore();
  const demo = await createDemo({ domain: 'centro.test', seed: 2026 }, { sessions, now: () => NOW });
  return { demo, sessions };
}

/** Empieza el login en `app` y elige la cuenta en el Google falso de `google`. */
async function chooseAccount(app: Demo, google: Demo, subject: string) {
  const { location, flow } = await startLogin(app.deps.config, ORIGIN);
  const url = new URL(location);
  expect(url.origin + url.pathname).toBe(ORIGIN + DEMO_AUTHORIZE_PATH);
  const check = google.oidc.checkAuthorize(url.searchParams, CALLBACK);
  if (!check.ok) throw new Error(check.reason);
  return { flow, code: google.oidc.issueCode(check.request, subject) ?? '' };
}

describe('createDemo', () => {
  it('every invented teacher logs in through the real callback with their own identity', async () => {
    const { demo, sessions } = await setup();
    expect(demo.accounts.length).toBeGreaterThan(1);
    for (const account of demo.accounts) {
      const { flow, code } = await chooseAccount(demo, demo, account.subject);
      const result = await finishLogin(new URL(`${CALLBACK}?code=${code}&state=${flow.state}`), flow, demo.deps);
      expect(result.location).toBe('/');
      const session = await sessions.get(result.sessionToken ?? '');
      expect(session).toMatchObject({ userId: account.subject, email: account.email, name: account.name });
    }
  });

  it('the real callback rejects a token signed by another fake Google', async () => {
    const { demo } = await setup();
    const { demo: other } = await setup();
    const { flow, code } = await chooseAccount(demo, other, other.accounts[0]?.subject ?? '');
    const { clientId } = other.deps.config;
    const idToken = await other.oidc.exchange({ code, codeVerifier: flow.verifier, clientId, redirectUri: CALLBACK });
    await expect(demo.deps.verifyIdToken(idToken)).rejects.toThrow();
  });
});
