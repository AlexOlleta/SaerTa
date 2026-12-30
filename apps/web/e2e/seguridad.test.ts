import { expect, test } from '@playwright/test';
import { conectarComo } from './cuentas';
import { rutas } from './rutas';

for (const { ruta, sesion, cuenta } of rutas) {
  test.describe(`seguridad de ${ruta}`, () => {
    test('envía la CSP con nonce y los scripts en línea lo llevan', async ({ page }) => {
      if (sesion) await conectarComo(page, cuenta);
      const request = page.request;
      const respuesta = await request.get(ruta);
      const csp = respuesta.headers()['content-security-policy'] ?? '';
      const nonce = /script-src 'self' 'nonce-([^']+)'/.exec(csp)?.[1];
      expect(nonce, csp).toBeTruthy();
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain('unsafe-inline');
      expect(csp).not.toContain('unsafe-eval');

      const html = await respuesta.text();
      const scripts = html.match(/<script\b[^>]*>/g) ?? [];
      for (const script of scripts.filter((s) => !/\ssrc=/.test(s))) {
        expect(script).toContain(`nonce="${nonce}"`);
      }
    });

    test('cada respuesta usa un nonce distinto', async ({ page }) => {
      if (sesion) await conectarComo(page, cuenta);
      const request = page.request;
      const nonce = async () =>
        (await request.get(ruta)).headers()['content-security-policy']?.match(/nonce-[^']+/)?.[0];
      expect(await nonce()).not.toBe(await nonce());
    });

    test('envía las cabeceras de seguridad', async ({ page }) => {
      if (sesion) await conectarComo(page, cuenta);
      const request = page.request;
      const cabeceras = (await request.get(ruta)).headers();
      expect(cabeceras['strict-transport-security']).toBe('max-age=63072000; includeSubDomains');
      expect(cabeceras['x-content-type-options']).toBe('nosniff');
      expect(cabeceras['x-frame-options']).toBe('DENY');
      expect(cabeceras['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(cabeceras['permissions-policy']).toContain('camera=()');
    });

    test('el navegador no registra violaciones de la CSP', async ({ page }) => {
      if (sesion) await conectarComo(page, cuenta);
      const errores: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errores.push(m.text());
      });
      await page.goto(ruta);
      await page.waitForLoadState('networkidle');
      expect(errores).toEqual([]);
    });
  });
}
