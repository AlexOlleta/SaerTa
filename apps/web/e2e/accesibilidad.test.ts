import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { conectarComo } from './cuentas';
import { rutas } from './rutas';

for (const { ruta, sesion, cuenta } of rutas) {
  test.describe(`accesibilidad de ${ruta}`, () => {
    test.beforeEach(async ({ page }) => {
      if (sesion) await conectarComo(page, cuenta);
      await page.goto(ruta);
    });

    test('declara el idioma español y un título', async ({ page }) => {
      await expect(page.locator('html')).toHaveAttribute('lang', 'es');
      await expect(page).toHaveTitle(/\S/);
    });

    test('tiene landmarks y un solo h1', async ({ page }) => {
      await expect(page.getByRole('banner')).toHaveCount(1);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('contentinfo')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
    });

    test('el primer Tab muestra el enlace para saltar al contenido', async ({ page }) => {
      const salto = page.getByRole('link', { name: 'Saltar al contenido' });
      await page.keyboard.press('Tab');
      await expect(salto).toBeFocused();
      await expect(salto).toBeInViewport();
      await salto.press('Enter');
      await expect(page).toHaveURL(/#contenido$/);
      await expect(page.locator('main#contenido')).toBeVisible();
    });

    test('axe no encuentra violaciones WCAG 2.2 AA', async ({ page }) => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  });
}
