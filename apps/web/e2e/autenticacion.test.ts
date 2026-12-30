import { expect, test } from '@playwright/test';
import { entornoE2E } from './entorno';

test('sin sesión, cualquier página lleva a /acceso', async ({ page }) => {
  for (const ruta of ['/', '/clases', '/acceso/otra']) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/acceso$/);
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entra en SaerTa');
});

// La URL real de Google se comprueba en los tests unitarios de startLogin; aquí, la del Google falso.
test('el botón lleva al Google falso con PKCE, nonce y el dominio del centro', async ({ request, baseURL }) => {
  const respuesta = await request.get('/auth/login', { maxRedirects: 0 });
  expect(respuesta.status()).toBe(303);
  const destino = new URL(respuesta.headers()['location'] ?? '');
  expect(destino.origin + destino.pathname).toBe(`${baseURL}/demo/google/authorize`);
  expect(destino.searchParams.get('client_id')).toBe('demo.apps.googleusercontent.test');
  expect(destino.searchParams.get('hd')).toBe(entornoE2E.SAERTA_DOMINIO_CENTRO);
  expect(destino.searchParams.get('code_challenge_method')).toBe('S256');
  expect(destino.searchParams.get('redirect_uri')).toMatch(/\/auth\/callback$/);
  expect(destino.searchParams.get('state')).toBeTruthy();
  expect(destino.searchParams.get('nonce')).toBeTruthy();

  const cookie = respuesta.headersArray().find((h) => h.name.toLowerCase() === 'set-cookie')?.value ?? '';
  expect(cookie).toMatch(/^teacher_login_flow=/);
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/Secure/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  expect(cookie).toMatch(/Path=\/auth/i);
});

test('un callback sin el login previo se rechaza sin crear sesión', async ({ request }) => {
  const respuesta = await request.get('/auth/callback?code=inventado&state=inventado', { maxRedirects: 0 });
  expect(respuesta.status()).toBe(303);
  expect(respuesta.headers()['location']).toBe('/acceso?motivo=error');
  const cookies = respuesta.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie');
  expect(cookies.some((c) => c.value.startsWith('__Host-teacher-session='))).toBe(false);
});

test('una cookie de sesión inventada no da acceso', async ({ request }) => {
  const respuesta = await request.get('/', {
    headers: { cookie: '__Host-teacher-session=inventada' },
    maxRedirects: 0,
  });
  expect(respuesta.status()).toBe(303);
  expect(respuesta.headers()['location']).toBe('/acceso');
});

test('explica el rechazo por dominio sin datos de la cuenta en la URL', async ({ page }) => {
  await page.goto('/acceso?motivo=dominio');
  await expect(page.getByRole('alert')).toHaveText(/Solo se puede entrar con una cuenta de Google del centro/);
});

test('cerrar sesión exige POST desde el propio origen (CSRF)', async ({ request }) => {
  const respuesta = await request.post('/auth/logout', {
    headers: { origin: 'https://malicioso.example', 'content-type': 'application/x-www-form-urlencoded' },
    maxRedirects: 0,
  });
  expect(respuesta.status()).toBe(403);
});
