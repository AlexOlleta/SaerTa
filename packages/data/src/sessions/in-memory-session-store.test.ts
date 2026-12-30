import { describe, expect, it } from 'vitest';
import { InMemorySessionStore } from './in-memory-session-store';
import { hashSessionToken } from './session-store';
import { sessionStoreContract } from './session-store.contract.testing';

sessionStoreContract('InMemorySessionStore', () => new InMemorySessionStore());

describe('hashSessionToken', () => {
  it('is a deterministic SHA-256 in base64url', async () => {
    // SHA-256("abc") de FIPS 180-2.
    expect(await hashSessionToken('abc')).toBe('ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
    expect(await hashSessionToken('abc')).toBe(await hashSessionToken('abc'));
  });
});
