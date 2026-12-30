import { describe, expect, it } from 'vitest';
import { applySecurityHeaders, cspDirectives, ROUTE_ANNOUNCER_STYLE_HASH, securityHeaders } from './security-headers';

describe('cspDirectives', () => {
  it('only allows own origin by default and blocks plugins, base and framing', () => {
    expect(cspDirectives['default-src']).toEqual(['self']);
    expect(cspDirectives['object-src']).toEqual(['none']);
    expect(cspDirectives['base-uri']).toEqual(['none']);
    expect(cspDirectives['frame-ancestors']).toEqual(['none']);
    expect(cspDirectives['form-action']).toEqual(['self']);
    expect(cspDirectives['upgrade-insecure-requests']).toBe(true);
  });

  it('never allows inline or eval code (SvelteKit adds the nonce)', () => {
    const all = Object.values(cspDirectives).flatMap((v) => (Array.isArray(v) ? v : []));
    expect(all).not.toContain('unsafe-inline');
    expect(all).not.toContain('unsafe-eval');
    expect(cspDirectives['script-src']).toEqual(['self']);
    expect(cspDirectives['style-src']).toEqual(['self']);
  });

  it('only allows the inline style attribute of the route announcer, by hash', () => {
    expect(cspDirectives['style-src-attr']).toEqual(['unsafe-hashes', ROUTE_ANNOUNCER_STYLE_HASH]);
    expect(ROUTE_ANNOUNCER_STYLE_HASH).toMatch(/^sha256-[A-Za-z0-9+/]{43}=$/);
  });
});

describe('securityHeaders', () => {
  it('includes HSTS of two years with subdomains', () => {
    expect(securityHeaders['strict-transport-security']).toBe('max-age=63072000; includeSubDomains');
  });

  it('includes the basic hardening headers', () => {
    expect(securityHeaders).toMatchObject({
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-resource-policy': 'same-origin',
      'x-frame-options': 'DENY',
    });
  });

  it('denies sensitive browser features', () => {
    const policy = securityHeaders['permissions-policy'];
    for (const feature of ['camera', 'microphone', 'geolocation', 'payment', 'usb']) {
      expect(policy).toContain(`${feature}=()`);
    }
  });
});

describe('applySecurityHeaders', () => {
  it('sets every header on the response', () => {
    const headers = new Headers();
    applySecurityHeaders(headers);
    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(headers.get(name)).toBe(value);
    }
  });

  it('overwrites weaker values set earlier', () => {
    const headers = new Headers({ 'x-frame-options': 'SAMEORIGIN' });
    applySecurityHeaders(headers);
    expect(headers.get('x-frame-options')).toBe('DENY');
  });
});
