import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

type Env = Readonly<Record<string, string | undefined>>;

/** Raíz del proyecto desde la carpeta en la que corre la app. */
export function findProjectRoot(from: string): string {
  for (let folder = resolve(from); ; folder = dirname(folder)) {
    if (existsSync(join(folder, 'pnpm-workspace.yaml'))) return folder;
    if (dirname(folder) === folder) return resolve(from);
  }
}

/** Carpeta de descargas (ADR 0008). Lanza, y la app no arranca, si está dentro del proyecto. */
export function readDownloadsFolder(env: Env, places: { home: string; project: string; demo: boolean }): string {
  const chosen = env['SAERTA_CARPETA_ENTREGAS']?.trim();
  if (chosen && !isAbsolute(chosen)) throw new Error('SAERTA_CARPETA_ENTREGAS debe ser una ruta completa');
  const folder = resolve(chosen || join(places.home, places.demo ? 'SaerTa-demo' : 'SaerTa'));
  const inside = relative(places.project, folder);
  if (!inside.startsWith('..') && !isAbsolute(inside)) {
    throw new Error('Las entregas no se pueden guardar dentro del proyecto: cambia SAERTA_CARPETA_ENTREGAS');
  }
  return folder;
}
