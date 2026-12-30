import { expect, test } from '@playwright/test';
import { docentes, entrarComo } from './cuentas';

for (const cuenta of docentes.slice(0, 2)) {
  test(`${cuenta.id}: entra con el Google falso, ve su nombre y sale`, async ({ page }) => {
    await entrarComo(page, cuenta);
    await expect(page.getByText('Modo demostración: datos inventados.')).toBeVisible();
    await expect(page.getByRole('banner')).toContainText(cuenta.name);

    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/acceso$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/acceso$/);
  });
}

test('las cookies tienen nombre propio y no chocan con las de otras apps en localhost', async ({ page }) => {
  await entrarComo(page, docentes[0] ?? { id: '', name: '', email: '' });
  const nombres = (await page.context().cookies()).map((c) => c.name);
  expect(nombres).toContain('__Host-teacher-session');
  expect(nombres).not.toContain('__Host-session');
});

test('el Google falso rechaza una cuenta que no es del centro inventado', async ({ page, baseURL }) => {
  await page.goto('/auth/login');
  const respuesta = await page.request.post(page.url(), {
    form: { cuenta: 'demo-docente-999' },
    headers: { origin: baseURL ?? '' },
    maxRedirects: 0,
  });
  expect(respuesta.status()).toBe(400);
});

test('el Google falso no acepta peticiones manipuladas', async ({ page }) => {
  await page.goto('/auth/login');
  const url = new URL(page.url());
  url.searchParams.set('redirect_uri', 'https://malicioso.example/auth/callback');
  await page.goto(url.toString());
  await expect(page.getByRole('alert')).toHaveText(/La petición de acceso no es válida/);
  await expect(page.getByRole('button', { name: /@centro\.test/ })).toHaveCount(0);
});
