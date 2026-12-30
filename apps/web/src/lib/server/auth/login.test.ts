import { describe, expect, it } from 'vitest';
import { config, ORIGIN } from './auth.testing';
import { parseLoginFlow, serializeLoginFlow, startLogin } from './login';

describe('startLogin', () => {
  it('redirects to Google with PKCE, nonce, state and the school domain', async () => {
    const { location, flow } = await startLogin(config, ORIGIN);
    const url = new URL(location);
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/auth/callback`);
    expect(url.searchParams.get('hd')).toBe('centro.test');
    expect(url.searchParams.get('state')).toBe(flow.state);
    expect(url.searchParams.get('nonce')).toBe(flow.nonce);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).not.toBe(flow.verifier);
    expect(location).not.toContain(flow.verifier);
  });

  it('uses fresh random values every time', async () => {
    const a = (await startLogin(config, ORIGIN)).flow;
    const b = (await startLogin(config, ORIGIN)).flow;
    expect(a.state).not.toBe(b.state);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.verifier).not.toBe(b.verifier);
  });
});

describe('login flow cookie', () => {
  it('round-trips', () => {
    const flow = { state: 's', nonce: 'n', verifier: 'v' };
    expect(parseLoginFlow(serializeLoginFlow(flow))).toEqual(flow);
  });

  it('rejects missing or tampered values', () => {
    expect(parseLoginFlow(undefined)).toBeNull();
    expect(parseLoginFlow('')).toBeNull();
    expect(parseLoginFlow('a.b')).toBeNull();
    expect(parseLoginFlow('a.b.c.d')).toBeNull();
    expect(parseLoginFlow('a..c')).toBeNull();
  });
});
