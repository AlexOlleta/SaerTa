import { rm } from 'node:fs/promises';
import { entornoE2E } from './entorno';

/** Antes de todos los tests, sin descargas de otra vez. */
export default () => rm(entornoE2E.SAERTA_CARPETA_ENTREGAS, { recursive: true, force: true });
