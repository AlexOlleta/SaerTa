import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Configuración de los E2E (playwright.config.ts): modo demo, con docentes inventados y el Google falso. */
export const entornoE2E = {
  SAERTA_MODO_DEMO: '1',
  SAERTA_DOMINIO_CENTRO: 'centro.test',
  SAERTA_DEMO_SEMILLA: '2026',
  SAERTA_CARPETA_ENTREGAS: join(tmpdir(), 'saerta-e2e'),
};
