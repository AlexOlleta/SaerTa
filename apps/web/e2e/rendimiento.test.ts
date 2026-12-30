import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { conectarComo } from './cuentas';
import { rutas } from './rutas';

/** docs/estandares.md §7: ≤ 100 KB de JS comprimido en la carga inicial de cada ruta. */
const PRESUPUESTO_JS = 100 * 1024;

for (const { ruta, sesion, cuenta } of rutas) {
  test(`el JS inicial de ${ruta} cabe en 100 KB comprimidos`, async ({ page }) => {
    if (sesion) await conectarComo(page, cuenta);
    const pendientes: Promise<number>[] = [];
    page.on('response', (r) => {
      if (r.request().resourceType() === 'script') {
        pendientes.push(r.body().then((b) => gzipSync(b).length));
      }
    });
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    const total = (await Promise.all(pendientes)).reduce((a, b) => a + b, 0);
    expect(pendientes.length).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(PRESUPUESTO_JS);
  });
}
