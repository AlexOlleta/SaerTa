import { execFile } from 'node:child_process';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { type BrowserContext, chromium } from '@playwright/test';

/** El Chromium completo: el que usa el resto de tests no admite extensiones. Vale otra versión instalada. */
function navegador(): string {
  const previsto = chromium.executablePath();
  if (existsSync(previsto)) return previsto;
  const [, base = '', dentro = ''] = /^(.*)[\\/]chromium-\d+[\\/](.*)$/.exec(previsto) ?? [];
  const otros = existsSync(base) ? readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)) : [];
  const encontrado = otros
    .sort()
    .reverse()
    .map((d) => join(base, d, dentro))
    .find((camino) => existsSync(camino));
  if (!encontrado) throw new Error('Falta Chromium: pnpm --filter @saerta/web exec playwright install chromium');
  // La ruta real: Windows no arranca Chromium desde una carpeta redirigida.
  return realpathSync.native(encontrado);
}

/** Un Chromium con la extensión de verdad, compilada para la dirección de los tests. */
export async function abrirConExtension(baseURL: string): Promise<{
  contexto: BrowserContext;
  cerrar: () => Promise<void>;
}> {
  const temporal = await mkdtemp(join(tmpdir(), 'saerta-extension-'));
  const salida = join(temporal, 'dist');
  const compilar = [resolve('../extension/build.mjs'), '--puerto', new URL(baseURL).port, '--salida', salida];
  await promisify(execFile)(process.execPath, compilar);
  const contexto = await chromium.launchPersistentContext(join(temporal, 'perfil'), {
    executablePath: navegador(),
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [
      '--headless=new',
      `--disable-extensions-except=${salida}`,
      `--load-extension=${salida}`,
      // Ninguna petición sale de este ordenador, tampoco si algo se escapa de la simulación.
      '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost',
    ],
    baseURL,
    locale: 'es-ES',
  });
  // Un paso atascado falla pronto y dice cuál es.
  contexto.setDefaultTimeout(10_000);
  return {
    contexto,
    cerrar: async () => {
      await contexto.close();
      await rm(temporal, { recursive: true, force: true });
    },
  };
}
