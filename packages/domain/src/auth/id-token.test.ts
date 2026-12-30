import { describe, expect, it } from 'vitest';
import { type ClaimsExpectations, checkIdTokenClaims } from './id-token';

const now = new Date('2026-10-01T09:00:00Z');
const nowSeconds = now.getTime() / 1000;

const expected: ClaimsExpectations = {
  clientId: 'client-123.apps.googleusercontent.test',
  allowedDomain: 'centro.test',
  nonce: 'nonce-abc',
  now,
};

const valid = {
  iss: 'https://accounts.google.com',
  aud: expected.clientId,
  sub: '1000001',
  exp: nowSeconds + 3600,
  iat: nowSeconds - 10,
  email: 'docente.prueba@centro.test',
  email_verified: true,
  hd: 'centro.test',
  nonce: 'nonce-abc',
  name: 'Docente Prueba',
};

const reason = (claims: unknown, overrides: Partial<ClaimsExpectations> = {}) => {
  const result = checkIdTokenClaims(claims, { ...expected, ...overrides });
  return result.ok ? 'ok' : result.reason;
};

describe('checkIdTokenClaims', () => {
  it('accepts a verified account of the school domain', () => {
    expect(checkIdTokenClaims(valid, expected)).toEqual({
      ok: true,
      identity: { subject: '1000001', email: 'docente.prueba@centro.test', name: 'Docente Prueba' },
    });
  });

  it('accepts the issuer without scheme and a missing name', () => {
    const { name: _name, ...noName } = valid;
    const result = checkIdTokenClaims({ ...noName, iss: 'accounts.google.com' }, expected);
    expect(result).toEqual({ ok: true, identity: { subject: '1000001', email: valid.email, name: null } });
  });

  it('compares domains and emails without case', () => {
    expect(reason({ ...valid, hd: 'Centro.TEST', email: 'Docente.Prueba@CENTRO.test' })).toBe('ok');
    expect(reason(valid, { allowedDomain: 'CENTRO.test' })).toBe('ok');
  });

  describe('rejects other domains', () => {
    it('rejects an account of another Workspace domain', () => {
      expect(reason({ ...valid, hd: 'otro.test', email: 'alguien@otro.test' })).toBe('wrong_domain');
    });

    it('rejects a personal account without hd', () => {
      const { hd: _hd, ...personal } = valid;
      expect(reason({ ...personal, email: 'alguien@example.com' })).toBe('wrong_domain');
    });

    it('rejects another hd even with an email of the school domain', () => {
      expect(reason({ ...valid, hd: 'otro.test' })).toBe('wrong_domain');
    });

    it('rejects a school hd with an email of another domain', () => {
      expect(reason({ ...valid, email: 'alguien@otro.test' })).toBe('wrong_domain');
    });

    it('rejects a subdomain or a domain that only ends like the school one', () => {
      expect(reason({ ...valid, hd: 'sub.centro.test', email: 'a@sub.centro.test' })).toBe('wrong_domain');
      expect(reason({ ...valid, hd: 'falsocentro.test', email: 'a@falsocentro.test' })).toBe('wrong_domain');
      expect(reason({ ...valid, email: 'a@falsocentro.test' })).toBe('wrong_domain');
    });
  });

  it('rejects an unverified email', () => {
    expect(reason({ ...valid, email_verified: false })).toBe('email_not_verified');
  });

  it('rejects another issuer', () => {
    expect(reason({ ...valid, iss: 'https://accounts.example.com' })).toBe('wrong_issuer');
  });

  it('rejects a token for another client', () => {
    expect(reason({ ...valid, aud: 'otro-cliente' })).toBe('wrong_audience');
  });

  it('rejects an expired token, including the exact expiry second', () => {
    expect(reason({ ...valid, exp: nowSeconds - 1 })).toBe('expired');
    expect(reason({ ...valid, exp: nowSeconds })).toBe('expired');
  });

  it('rejects a missing or different nonce', () => {
    expect(reason({ ...valid, nonce: 'otro' })).toBe('nonce_mismatch');
    const { nonce: _nonce, ...noNonce } = valid;
    expect(reason(noNonce)).toBe('nonce_mismatch');
  });

  it('rejects malformed claims', () => {
    expect(reason(null)).toBe('invalid_claims');
    expect(reason({ ...valid, sub: '' })).toBe('invalid_claims');
    expect(reason({ ...valid, email_verified: 'true' })).toBe('invalid_claims');
    expect(reason({ ...valid, exp: 'mañana' })).toBe('invalid_claims');
  });

  it('refuses to run without a configured domain, client or nonce', () => {
    expect(() => checkIdTokenClaims(valid, { ...expected, allowedDomain: ' ' })).toThrow(/allowedDomain/);
    expect(() => checkIdTokenClaims(valid, { ...expected, clientId: '' })).toThrow(/clientId/);
    expect(() => checkIdTokenClaims(valid, { ...expected, nonce: '' })).toThrow(/nonce/);
  });
});
