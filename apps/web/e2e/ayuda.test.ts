import { expect, test } from '@playwright/test';
import { clases, conectarComo, docente } from './cuentas';

const clase = clases.find((c) => c.teacherId === docente.id);

test('el menú lleva a la ayuda y dice dónde estás', async ({ page }) => {
  await page.goto('/ayuda');
  await expect(page).toHaveURL(/\/acceso$/);
  await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0);
  await conectarComo(page, docente);
  await page.goto('/clases');
  const menu = page.getByRole('navigation', { name: 'Principal' });
  const [mias, ayuda] = [menu.getByRole('link', { name: 'Mis clases' }), menu.getByRole('link', { name: 'Ayuda' })];
  await expect(mias).toHaveAttribute('aria-current', 'page');
  await page.goto(`/clases/${clase?.course.id}`);
  await expect(mias).toHaveAttribute('aria-current', 'true');
  await ayuda.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ayuda');
  await expect(ayuda).toHaveAttribute('aria-current', 'page');
  await expect(mias).not.toHaveAttribute('aria-current');
});

test('el índice lleva a cada apartado y las leyendas explican los símbolos', async ({ page }) => {
  await conectarComo(page, docente);
  await page.goto('/ayuda');
  const indice = page.getByRole('navigation', { name: 'En esta página' });
  await expect(indice.getByRole('link')).toHaveCount(6);
  for (const enlace of await indice.getByRole('link').all()) {
    const titulo = (await enlace.textContent()) ?? '';
    await enlace.click();
    await expect(page.getByRole('heading', { level: 2, name: titulo })).toBeInViewport();
  }
  const significa = (simbolo: string | RegExp) =>
    page
      .locator('.legend > div')
      .filter({ has: page.locator('dt', { hasText: simbolo }) })
      .locator('dd');
  await expect(significa('Devuelta')).toHaveText('Ya se lo has devuelto.');
  await expect(significa('Nube')).toContainText('La nota se puso en Classroom');
  await expect(significa('Listos para devolver')).toContainText('elijas a quién');
  await expect(significa('Compruébalo')).toContainText('No se sabe si salió');
});

test('en un móvil cabe todo, también el menú', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await conectarComo(page, docente);
  await page.goto('/ayuda');
  await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Ayuda' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
