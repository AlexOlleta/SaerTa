import { describe, expect, it } from 'vitest';
import { readAuthConfig } from './config';

const env = {
  GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.test',
  GOOGLE_CLIENT_SECRET: 'secreto-falso',
  SAERTA_DOMINIO_CENTRO: ' Centro.TEST ',
};

describe('readAuthConfig', () => {
  it('reads and normalises the configuration', () => {
    expect(readAuthConfig(env)).toEqual({
      clientId: 'client-123.apps.googleusercontent.test',
      clientSecret: 'secreto-falso',
      allowedDomain: 'centro.test',
    });
  });

  it('fails naming the missing variable, without showing values', () => {
    for (const name of Object.keys(env)) {
      const error = (() => {
        try {
          readAuthConfig({ ...env, [name]: '  ' });
        } catch (e) {
          return String(e);
        }
        return '';
      })();
      expect(error).toContain(name);
      expect(error).not.toContain('secreto');
    }
  });
});
