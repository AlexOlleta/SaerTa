import { HttpResponse } from 'msw';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLASSROOM_SCOPES } from './classroom';
import { CLIENT_ID, createFakeGoogle } from './fake-google.testing';
import { buildIncrementalAuthorizationUrl, exchangeCodeForAccess, missingScopes } from './incremental-auth';

// Autorización incremental (ADR 0006): un ámbito más solo cuando se usa.
const [SCOPE] = CLASSROOM_SCOPES;
const config = {
  clientId: CLIENT_ID,
  clientSecret: 'secreto-falso',
  redirectUri: 'http://localhost:4174/auth/classroom/callback',
};
const google = await createFakeGoogle();

beforeAll(() => google.server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => google.server.close());

describe('buildIncrementalAuthorizationUrl', () => {
  it('asks only for the new scope, keeps the granted ones and pins the signed-in account', () => {
    const url = buildIncrementalAuthorizationUrl(config, {
      scope: SCOPE,
      state: 'estado',
      nonce: 'nonce',
      codeChallenge: 'reto',
      hostedDomain: 'centro.test',
      loginHint: 'tutora@centro.test',
    });
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    // Sin `prompt`: si ya lo concedió, Google no vuelve a preguntar.
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: CLIENT_ID,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: `openid ${SCOPE}`,
      include_granted_scopes: 'true',
      login_hint: 'tutora@centro.test',
      state: 'estado',
      nonce: 'nonce',
      code_challenge: 'reto',
      code_challenge_method: 'S256',
      hd: 'centro.test',
    });
  });

  it('uses the fake Google of demo mode when configured', () => {
    const url = buildIncrementalAuthorizationUrl(
      { ...config, authorizationUrl: 'http://localhost:4174/demo/google/authorize' },
      {
        scope: 'x',
        state: 's',
        nonce: 'n',
        codeChallenge: 'c',
        hostedDomain: 'centro.test',
        loginHint: 'a@centro.test',
      },
    );
    expect(url.origin + url.pathname).toBe('http://localhost:4174/demo/google/authorize');
  });
});

describe('exchangeCodeForAccess', () => {
  it('returns the ID token, the access token and the granted scopes', async () => {
    google.respondToTokenRequest(() =>
      HttpResponse.json({
        id_token: 'id.token.prueba',
        access_token: 'acceso',
        expires_in: 3599,
        scope: `openid ${SCOPE} https://www.googleapis.com/auth/userinfo.email`,
      }),
    );
    await expect(exchangeCodeForAccess(config, { code: 'c', codeVerifier: 'v' })).resolves.toEqual({
      idToken: 'id.token.prueba',
      accessToken: 'acceso',
      expiresInSeconds: 3599,
      scopes: ['openid', SCOPE, 'https://www.googleapis.com/auth/userinfo.email'],
    });
  });

  it('fails without an access token or an ID token, and when Google rejects the code', async () => {
    google.respondToTokenRequest(() => HttpResponse.json({ id_token: 'x', expires_in: 9, scope: 'openid' }));
    await expect(exchangeCodeForAccess(config, { code: 'c', codeVerifier: 'v' })).rejects.toMatchObject({
      code: 'invalid_token_response',
    });
    google.respondToTokenRequest(() => HttpResponse.json({ access_token: 'a', expires_in: 9, scope: 'openid' }));
    await expect(exchangeCodeForAccess(config, { code: 'c', codeVerifier: 'v' })).rejects.toMatchObject({
      code: 'invalid_token_response',
    });
    google.respondToTokenRequest(() => HttpResponse.json({ error: 'access_denied' }, { status: 400 }));
    await expect(exchangeCodeForAccess(config, { code: 'c', codeVerifier: 'v' })).rejects.toMatchObject({
      code: 'token_exchange_failed',
    });
  });

  it('a response without scope means no extra scope was granted', async () => {
    google.respondToTokenRequest(() => HttpResponse.json({ id_token: 'x', access_token: 'a', expires_in: 9 }));
    await expect(exchangeCodeForAccess(config, { code: 'c', codeVerifier: 'v' })).resolves.toMatchObject({
      scopes: [],
    });
  });
});

describe('missingScopes', () => {
  const auth = (name: string) => `https://www.googleapis.com/auth/classroom.${name}`;

  it('returns only what was not granted, ignoring extra scopes', () => {
    const wanted = [auth('courses.readonly'), auth('rosters.readonly')];
    expect(missingScopes(wanted, ['openid', ...wanted])).toEqual([]);
    expect(missingScopes(wanted, [auth('courses.readonly')])).toEqual([auth('rosters.readonly')]);
  });

  it('treats student-submissions as coursework, but only for the same people and access', () => {
    const wanted = [auth('coursework.students.readonly')];
    expect(missingScopes(wanted, [auth('student-submissions.students.readonly')])).toEqual([]);
    expect(missingScopes(wanted, [auth('student-submissions.me.readonly')])).toEqual(wanted);
  });
});
