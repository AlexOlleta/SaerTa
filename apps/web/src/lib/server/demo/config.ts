import { isTestDomain } from '@saerta/integrations';

export interface DemoConfig {
  /** Dominio del centro inventado, siempre `.test`. */
  domain: string;
  /** Semilla de los datos inventados. */
  seed: number;
}

type Env = Readonly<Record<string, string | undefined>>;

const DEFAULT_SEED = 2026;

/**
 * Modo demo (docs/specs/fase-0.md): `null` si está apagado. Lanza, y el servidor no
 * arranca, si está encendido con un dominio que no es `.test` o dentro de Cloud Run.
 */
export function readDemoConfig(env: Env): DemoConfig | null {
  if (env['SAERTA_MODO_DEMO']?.trim() !== '1') return null;

  if (env['K_SERVICE']) {
    throw new Error('SAERTA_MODO_DEMO no se puede activar en Cloud Run');
  }
  const domain = env['SAERTA_DOMINIO_CENTRO']?.trim().toLowerCase() ?? '';
  if (!isTestDomain(domain)) {
    throw new Error('SAERTA_MODO_DEMO exige que SAERTA_DOMINIO_CENTRO acabe en .test (p. ej. centro.test)');
  }
  const rawSeed = env['SAERTA_DEMO_SEMILLA']?.trim();
  const seed = rawSeed ? Number(rawSeed) : DEFAULT_SEED;
  if (!Number.isSafeInteger(seed) || seed < 1) {
    throw new Error('SAERTA_DEMO_SEMILLA debe ser un entero positivo');
  }
  return { domain, seed };
}
