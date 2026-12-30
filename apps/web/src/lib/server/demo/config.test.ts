import { describe, expect, it } from 'vitest';
import { readDemoConfig } from './config';

const base = { SAERTA_MODO_DEMO: '1', SAERTA_DOMINIO_CENTRO: 'Centro.test' };

describe('readDemoConfig', () => {
  it('is off unless SAERTA_MODO_DEMO is exactly 1', () => {
    expect(readDemoConfig({})).toBeNull();
    expect(readDemoConfig({ ...base, SAERTA_MODO_DEMO: '' })).toBeNull();
    expect(readDemoConfig({ ...base, SAERTA_MODO_DEMO: 'true' })).toBeNull();
    expect(readDemoConfig({ ...base, SAERTA_MODO_DEMO: '0' })).toBeNull();
  });

  it('reads the .test domain and the default seed', () => {
    expect(readDemoConfig(base)).toEqual({ domain: 'centro.test', seed: 2026 });
    expect(readDemoConfig({ ...base, SAERTA_DEMO_SEMILLA: ' 7 ' })).toEqual({ domain: 'centro.test', seed: 7 });
  });

  it.each(['centro.example.com', 'centro.es', 'centro.test.example.com', 'test', '.test', 'centro..test', ''])(
    'refuses to start with the domain "%s"',
    (domain) => {
      expect(() => readDemoConfig({ ...base, SAERTA_DOMINIO_CENTRO: domain })).toThrow(/\.test/);
    },
  );

  it('refuses to start without a domain', () => {
    expect(() => readDemoConfig({ SAERTA_MODO_DEMO: '1' })).toThrow(/\.test/);
  });

  it('refuses to start on Cloud Run', () => {
    expect(() => readDemoConfig({ ...base, K_SERVICE: 'saerta-pruebas' })).toThrow(/Cloud Run/);
  });

  it.each(['0', '-3', '1.5', 'abc'])('refuses the seed "%s"', (seed) => {
    expect(() => readDemoConfig({ ...base, SAERTA_DEMO_SEMILLA: seed })).toThrow(/SAERTA_DEMO_SEMILLA/);
  });
});
