import { generateKeyPair } from 'jose';
import { HttpResponse } from 'msw';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLIENT_ID, createFakeGoogle } from './fake-google.testing';
import { buildAuthorizationUrl, createIdTokenVerifier, exchangeCode, GoogleOAuthError } from './oauth';

const config = {
  clientId: CLIENT_ID,
  clientSecret: 'secreto-falso',
  redirectUri: 'http://localhost:4173/auth/callback',
};
const google = await createFakeGoogle();

beforeAll(() => google.server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => google.server.close());

describe('buildAuthorizationUrl', () => {
  it('asks Google for an OIDC code with PKCE, nonce and the school domain hint', () => {
    const url = buildAuthorizationUrl(config, {
      state: 'estado',
      nonce: 'nonce',
      codeChallenge: 'reto',
      hostedDomain: 'centro.test',
    });
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: CLIENT_ID,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: 'estado',
      nonce: 'nonce',
      code_challenge: 'reto',
      code_challenge_method: 'S256',
      hd: 'centro.test',
      prompt: 'select_account',
    });
  });
});

describe('exchangeCode', () => {
  it('sends the code with the verifier and returns the ID token', async () => {
    let sent: Record<string, string> = {};
    google.respondToTokenRequest((body) => {
      sent = Object.fromEntries(body);
      return HttpResponse.json({ id_token: 'token.de.prueba', access_token: 'acceso', expires_in: 3599 });
    });
    await expect(exchangeCode(config, { code: 'codigo', codeVerifier: 'verificador' })).resolves.toBe(
      'token.de.prueba',
    );
    expect(sent).toEqual({
      grant_type: 'authorization_code',
      code: 'codigo',
      code_verifier: 'verificador',
      client_id: CLIENT_ID,
      client_secret: 'secreto-falso',
      redirect_uri: config.redirectUri,
    });
  });

  it('fails without exposing the response when Google rejects the code', async () => {
    google.respondToTokenRequest(() => HttpResponse.json({ error: 'invalid_grant' }, { status: 400 }));
    const error = await exchangeCode(config, { code: 'x', codeVerifier: 'y' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoogleOAuthError);
    expect(error).toMatchObject({ code: 'token_exchange_failed', status: 400 });
    expect(String(error)).not.toContain('invalid_grant');
  });

  it('fails when the response has no ID token', async () => {
    google.respondToTokenRequest(() => HttpResponse.json({ access_token: 'acceso' }));
    await expect(exchangeCode(config, { code: 'x', codeVerifier: 'y' })).rejects.toMatchObject({
      code: 'invalid_token_response',
    });
  });

  it('fails when the response is not JSON', async () => {
    google.respondToTokenRequest(() => new HttpResponse('<html>', { status: 200 }));
    await expect(exchangeCode(config, { code: 'x', codeVerifier: 'y' })).rejects.toMatchObject({
      code: 'invalid_token_response',
    });
  });
});

describe('createIdTokenVerifier', () => {
  const verify = createIdTokenVerifier({ clientId: CLIENT_ID });

  it('returns the claims of a token signed by Google', async () => {
    const token = await google.sign({ sub: '1000001', hd: 'centro.test' });
    await expect(verify(token)).resolves.toMatchObject({ sub: '1000001', hd: 'centro.test', aud: CLIENT_ID });
  });

  it('rejects a token signed with another key', async () => {
    const { privateKey } = await generateKeyPair('RS256');
    await expect(verify(await google.sign({ sub: '1' }, privateKey))).rejects.toMatchObject({
      code: 'invalid_id_token',
    });
  });

  it('rejects a token for another client or already expired', async () => {
    const otherClient = createIdTokenVerifier({ clientId: 'otro-cliente' });
    await expect(otherClient(await google.sign({ sub: '1' }))).rejects.toMatchObject({ code: 'invalid_id_token' });
    await expect(verify(await google.sign({ sub: '1', exp: 1_000_000 }))).rejects.toMatchObject({
      code: 'invalid_id_token',
    });
  });

  it('rejects unsigned tokens and garbage', async () => {
    const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_');
    const header = b64url({ alg: 'none' });
    const body = b64url({ sub: '1', aud: CLIENT_ID });
    await expect(verify(`${header}.${body}.`)).rejects.toMatchObject({ code: 'invalid_id_token' });
    await expect(verify('no-es-un-token')).rejects.toMatchObject({ code: 'invalid_id_token' });
  });
});
