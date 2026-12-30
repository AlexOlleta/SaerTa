import { checkIdTokenClaims } from '@saerta/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeOidc, DEMO_CLIENT_ID, type FakeOidc, FakeOidcError } from './fake-oidc';
import { createIdTokenVerifier } from './oauth';
import { pkceChallenge } from './pkce';

const DOMAIN = 'centro.test';
const REDIRECT = 'http://localhost:4173/auth/callback';
const VERIFIER = 'verificador-de-prueba-con-longitud-suficiente-0123456789';
const accounts = [
  { subject: 'demo-pr-001', email: 'ana.ruiz@centro.test', name: 'Ana Ruiz' },
  { subject: 'demo-pr-002', email: 'luis.gil@centro.test', name: 'Luis Gil' },
];

let now = new Date('2026-10-01T08:00:00Z');
let oidc: FakeOidc;

async function authorizeQuery(overrides: Record<string, string | null> = {}) {
  const params: Record<string, string | null> = {
    client_id: DEMO_CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: 'code',
    scope: 'openid email profile',
    state: 'estado-1',
    nonce: 'nonce-1',
    code_challenge: await pkceChallenge(VERIFIER),
    code_challenge_method: 'S256',
    hd: DOMAIN,
    ...overrides,
  };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null) query.set(key, value);
  return query;
}

async function codeFor(subject = 'demo-pr-001') {
  const check = oidc.checkAuthorize(await authorizeQuery(), REDIRECT);
  if (!check.ok) throw new Error(check.reason);
  const code = oidc.issueCode(check.request, subject);
  if (!code) throw new Error('sin código');
  return code;
}

const exchange = (code: string, overrides: Partial<Parameters<FakeOidc['exchange']>[0]> = {}) =>
  oidc.exchange({ code, codeVerifier: VERIFIER, clientId: DEMO_CLIENT_ID, redirectUri: REDIRECT, ...overrides });

beforeEach(async () => {
  now = new Date('2026-10-01T08:00:00Z');
  oidc = await createFakeOidc({ domain: DOMAIN, accounts, now: () => now });
});

describe('createFakeOidc', () => {
  it('only works with a .test domain and accounts from that domain', async () => {
    await expect(createFakeOidc({ domain: 'centro.example.com', accounts: [] })).rejects.toThrow(/\.test/);
    await expect(createFakeOidc({ domain: 'test', accounts: [] })).rejects.toThrow(/\.test/);
    await expect(
      createFakeOidc({ domain: DOMAIN, accounts: [{ subject: 's', email: 'a@otro.test', name: 'A' }] }),
    ).rejects.toThrow(/dominio/);
  });

  it('lists the accounts it can sign for', () => {
    expect(oidc.accounts.map((a) => a.subject)).toEqual(['demo-pr-001', 'demo-pr-002']);
  });
});

describe('checkAuthorize', () => {
  it('accepts the request built by the login flow', async () => {
    const check = oidc.checkAuthorize(await authorizeQuery(), REDIRECT);
    expect(check).toMatchObject({ ok: true, request: { state: 'estado-1', redirectUri: REDIRECT } });
  });

  it.each([
    ['unknown_client', { client_id: 'otro.apps.googleusercontent.test' }],
    ['bad_redirect', { redirect_uri: 'https://malicioso.example/auth/callback' }],
    ['wrong_domain', { hd: 'otro.test' }],
    ['invalid_request', { response_type: 'token' }],
    ['invalid_request', { code_challenge_method: 'plain' }],
    ['invalid_request', { state: null }],
    ['invalid_request', { nonce: '' }],
    ['invalid_request', { code_challenge: null }],
  ])('rejects with %s', async (reason, overrides) => {
    expect(oidc.checkAuthorize(await authorizeQuery(overrides), REDIRECT)).toEqual({ ok: false, reason });
  });

  it('does not issue codes for unknown accounts', async () => {
    const check = oidc.checkAuthorize(await authorizeQuery(), REDIRECT);
    if (!check.ok) throw new Error(check.reason);
    expect(oidc.issueCode(check.request, 'demo-pr-999')).toBeNull();
  });
});

describe('exchange', () => {
  it('returns an ID token that passes the production checks', async () => {
    const idToken = await exchange(await codeFor());
    const verify = createIdTokenVerifier({ clientId: DEMO_CLIENT_ID, keys: oidc.keys, now: () => now });
    const claims = await verify(idToken);
    const result = checkIdTokenClaims(claims, {
      clientId: DEMO_CLIENT_ID,
      allowedDomain: DOMAIN,
      nonce: 'nonce-1',
      now,
    });
    expect(result).toEqual({
      ok: true,
      identity: { subject: 'demo-pr-001', email: 'ana.ruiz@centro.test', name: 'Ana Ruiz' },
    });
    expect(claims).toMatchObject({ hd: DOMAIN, email_verified: true });
  });

  it('codes are single use, even after a failed attempt', async () => {
    const code = await codeFor();
    await exchange(code);
    await expect(exchange(code)).rejects.toThrow(FakeOidcError);

    const other = await codeFor();
    await expect(exchange(other, { codeVerifier: 'otro-verificador' })).rejects.toThrow(FakeOidcError);
    await expect(exchange(other)).rejects.toThrow(FakeOidcError);
  });

  it('codes expire after 60 seconds', async () => {
    const code = await codeFor();
    now = new Date(now.getTime() + 61_000);
    await expect(exchange(code)).rejects.toMatchObject({ code: 'invalid_grant' });
  });

  it.each([
    ['invalid_grant', { code: 'inventado' }],
    ['invalid_grant', { codeVerifier: 'otro-verificador' }],
    ['invalid_grant', { redirectUri: 'http://localhost:4173/otro' }],
    ['invalid_client', { clientId: 'otro.apps.googleusercontent.test' }],
  ])('rejects with %s', async (code, overrides) => {
    await expect(exchange(await codeFor(), overrides)).rejects.toMatchObject({ code });
  });

  it('its tokens do not verify with other keys, and others do not verify with its keys', async () => {
    const other = await createFakeOidc({ domain: DOMAIN, accounts, now: () => now });
    const idToken = await exchange(await codeFor());
    await expect(
      createIdTokenVerifier({ clientId: DEMO_CLIENT_ID, keys: other.keys, now: () => now })(idToken),
    ).rejects.toThrow();
  });
});

describe('incremental authorization', () => {
  const CALENDAR = 'https://www.googleapis.com/auth/calendar.events';
  const CALENDAR_REDIRECT = 'http://localhost:4173/auth/calendar/callback';
  const both = [REDIRECT, CALENDAR_REDIRECT];

  async function calendarCode(subject = 'demo-pr-001') {
    const query = await authorizeQuery({
      redirect_uri: CALENDAR_REDIRECT,
      scope: `openid ${CALENDAR}`,
      login_hint: 'ana.ruiz@centro.test',
    });
    const check = oidc.checkAuthorize(query, both);
    if (!check.ok) throw new Error(check.reason);
    expect(check.request).toMatchObject({ scopes: ['openid', CALENDAR], loginHint: 'ana.ruiz@centro.test' });
    return oidc.issueCode(check.request, subject) ?? '';
  }

  it('accepts any of the app callbacks and nothing else', async () => {
    expect(oidc.checkAuthorize(await authorizeQuery({ redirect_uri: CALENDAR_REDIRECT }), both).ok).toBe(true);
    expect(oidc.checkAuthorize(await authorizeQuery({ redirect_uri: CALENDAR_REDIRECT }), REDIRECT)).toEqual({
      ok: false,
      reason: 'bad_redirect',
    });
    const check = oidc.checkAuthorize(await authorizeQuery({ redirect_uri: null }), both);
    expect(check).toEqual({ ok: false, reason: 'bad_redirect' });
  });

  it('issues an access token only valid for the granted scope, its account and one hour', async () => {
    const grant = await oidc.exchangeForAccess({
      code: await calendarCode(),
      codeVerifier: VERIFIER,
      clientId: DEMO_CLIENT_ID,
      redirectUri: CALENDAR_REDIRECT,
    });
    expect(grant.scopes).toEqual(['openid', CALENDAR]);
    const verify = createIdTokenVerifier({ clientId: DEMO_CLIENT_ID, keys: oidc.keys, now: () => now });
    await expect(verify(grant.idToken)).resolves.toMatchObject({ sub: 'demo-pr-001' });
    expect(oidc.accessTokenSubject(grant.accessToken, CALENDAR)).toBe('demo-pr-001');
    expect(oidc.accessTokenSubject(grant.accessToken, 'https://www.googleapis.com/auth/drive')).toBeNull();
    expect(oidc.accessTokenSubject('inventado', CALENDAR)).toBeNull();
    now = new Date(now.getTime() + 3_600_000);
    expect(oidc.accessTokenSubject(grant.accessToken, CALENDAR)).toBeNull();
  });

  it('a login code carries no Calendar scope', async () => {
    const grant = await oidc.exchangeForAccess({
      code: await codeFor(),
      codeVerifier: VERIFIER,
      clientId: DEMO_CLIENT_ID,
      redirectUri: REDIRECT,
    });
    expect(oidc.accessTokenSubject(grant.accessToken, CALENDAR)).toBeNull();
  });
});
