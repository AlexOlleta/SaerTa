import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { clases, conectarComo, docentes } from './cuentas';
import { entornoE2E } from './entorno';

// Otro docente, para no compartir descargas con el resto de tests. En serie: comparten la carpeta.
test.describe.configure({ mode: 'serial' });
const cuenta = docentes[1];
const clase = clases.find((c) => c.teacherId === cuenta?.id);
const ajena = clases.find((c) => c.teacherId === docentes[2]?.id);
const tarea = clase?.work[0];
if (!cuenta || !clase || !tarea || !ajena) throw new Error('Faltan clases inventadas');
const ruta = `/clases/${clase.course.id}/tareas/${tarea.work.id}/descarga`;
const carpeta = entornoE2E.SAERTA_CARPETA_ENTREGAS;
const entregadas = tarea.submissions.filter((s) => s.status === 'turnedIn').length;

async function darPermiso(page: Page) {
  await conectarComo(page, cuenta as NonNullable<typeof cuenta>);
  await page.goto(ruta);
  await page.getByRole('link', { name: 'Dar permiso para leer Drive' }).click();
  await expect(page.getByText('También quiere leer los archivos de su Drive.')).toBeVisible();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await expect(page).toHaveURL(new RegExp(`${ruta}$`));
}

test('descarga con códigos, sin nombres, y después lo borra', async ({ page }) => {
  await darPermiso(page);
  await page.getByRole('button', { name: 'Descargar' }).click();
  await expect(page.getByRole('status')).toContainText(`Entregas revisadas: ${entregadas}`);
  await expect(page.locator('tbody tr')).toHaveCount(entregadas);

  const ruta01 = (await page.locator('code').textContent()) ?? '';
  expect(ruta01.startsWith(carpeta)).toBe(true);
  const ficheros = await readdir(ruta01);
  expect(ficheros).toHaveLength(entregadas);
  for (const fichero of ficheros) {
    expect(fichero).toMatch(/^T\d{2}-A\d{2}\.md$/);
    const texto = await readFile(join(ruta01, fichero), 'utf8');
    for (const { fullName } of clase.students) expect(texto).not.toContain(fullName);
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  // El visor: con formato, sin nombres a la vista y de un trabajo al siguiente.
  const avisosCsp: string[] = [];
  page.on('console', (m) => m.type() === 'error' && avisosCsp.push(m.text()));
  await page
    .getByRole('link', { name: /^Ver T/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Trabajo T\d{2}-A\d{2}$/);
  await expect(page.getByRole('heading', { name: 'Ideas principales' })).toBeVisible();
  await expect(page.locator('.document li strong')).toHaveText('mar');
  const primero = await page.getByRole('heading', { level: 1 }).textContent();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.getByText('De quién es y trabajo original').click();
  await expect(page.getByRole('link', { name: 'Abrir en Classroom' })).toBeVisible();
  await page.getByRole('link', { name: /^Siguiente/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(primero ?? '');
  await expect(page.getByRole('link', { name: 'Abrir en Classroom' })).toBeHidden();
  expect((await page.goto(`${ruta}/T99-A01`))?.status()).toBe(404);
  expect(avisosCsp.filter((texto) => texto.includes('Content Security Policy'))).toEqual([]);
  await page.goto(ruta);

  await page.getByRole('button', { name: 'Borrar los adjuntos' }).click();
  await expect(page.getByRole('status')).toContainText('Adjuntos borrados');
  expect(await readdir(ruta01)).toEqual([]);
});

test('el visor enseña las fotos y solo a quien da la clase', async ({ page }) => {
  await darPermiso(page);
  const mural = ruta.replace(tarea.work.id, clase.work[2]?.work.id ?? '');
  await page.goto(mural);
  await page.getByLabel(/Incluir también las devueltas/).check();
  await page.getByRole('button', { name: 'Descargar' }).click();
  await expect(page.getByRole('status')).toContainText('Entregas revisadas');

  // Con avisos sin marcar no se pasa a Validar, tampoco escribiendo la dirección.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copiar la ruta de la carpeta' }).click();
  await expect(page.getByText('Copiado.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/entregas.T\d{2}$/);
  const validar = page.getByRole('link', { name: 'Siguiente: validar' });
  const avisos = page.locator('tbody').getByRole('checkbox');
  await expect(page.getByText(/^Para pasar a Validar, marca los avisos/)).toBeVisible();
  await expect(validar).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.goto(mural.replace('/descarga', '/correccion'));
  await expect(page).toHaveURL(/\/descarga$/);
  const total = await avisos.count();
  expect(total).toBeGreaterThan(1);
  // Con el teclado, sin perder el foco.
  await avisos.first().focus();
  await page.keyboard.press('Space');
  await expect(avisos.first()).toBeChecked();
  await page.waitForLoadState('networkidle');
  await expect(avisos.first()).toBeFocused();
  await page.reload();
  await expect(avisos.first()).toBeChecked();
  // Trabajo a trabajo: solo los que tienen aviso, confirmar y seguir, y al acabar, de vuelta.
  await page.getByRole('link', { name: `Revisar los que tienen aviso (${total - 1})` }).click();
  await expect(page.getByText(`Trabajo 2 de ${total}`)).toBeVisible();
  let conImagen = 0;
  for (let i = 2; i < total; i++) {
    await expect(page.getByText(`Trabajo ${i} de ${total}`)).toBeVisible();
    // La imagen de un Word, dentro de su texto y sin repetirla debajo.
    const dentro = page.locator('.plain-text img');
    if ((await dentro.count()) > 0) {
      conImagen += 1;
      await expect(dentro).toHaveJSProperty('naturalWidth', 240);
      await expect(page.locator('.work img')).toHaveCount(1);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    }
    await page.getByRole('button', { name: 'Marcar como revisado y seguir' }).click();
  }
  expect(conImagen).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Marcar como revisado y volver a Descargar' }).click();
  await expect(page).toHaveURL(/\/descarga$/);
  await expect(avisos.last()).toBeChecked();
  await expect(validar).toBeVisible();
  // Mientras se guarda, se dice; el botón sale al terminar.
  await avisos.last().uncheck();
  await expect(validar).toHaveCount(0);
  await expect(page.getByText('Comprobando los avisos…')).toHaveCount(0);
  let seguir = () => {};
  const espera = new Promise<void>((resolve) => {
    seguir = resolve;
  });
  await page.route('**/descarga?/revisar', async (envio) => {
    await espera;
    await envio.continue();
  });
  await avisos.last().check();
  await expect(page.getByText('Comprobando los avisos…')).toBeVisible();
  await expect(validar).toHaveCount(0);
  seguir();
  await expect(validar).toBeVisible();
  await expect(page.getByText('Comprobando los avisos…')).toHaveCount(0);
  // En Validar quedan tachados y sin casilla.
  await validar.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Validar');
  await expect(page.locator('td s')).toHaveCount(total);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.goto(mural);
  // Desmarcar uno vuelve a cerrar el paso.
  await avisos.first().uncheck();
  await expect(validar).toHaveCount(0);

  await page.locator('tbody tr').filter({ hasText: '.jpg' }).first().getByRole('link').click();
  const foto = page.getByRole('img', { name: /^Foto del trabajo/ });
  const direccion = (await foto.getAttribute('src')) ?? '';
  const respuesta = await page.request.get(direccion);
  expect(respuesta.headers()).toMatchObject({ 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' });
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

  await page.context().clearCookies();
  await conectarComo(page, docentes[2] as NonNullable<typeof cuenta>);
  expect((await page.request.get(direccion)).status()).toBe(404);
  expect((await page.goto(direccion.slice(0, direccion.lastIndexOf('/'))))?.status()).toBe(404);
});

test('denegar Drive lo explica y deja seguir viendo las clases', async ({ page }) => {
  await conectarComo(page, cuenta);
  await page.goto(ruta);
  await page.getByRole('link', { name: 'Dar permiso para leer Drive' }).click();
  await page.getByRole('button', { name: 'Denegar' }).click();
  await expect(page.getByRole('alert')).toContainText('Sin permiso para leer Drive');
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Mis clases' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mis clases');
});

test('no puedo descargar ni borrar lo de otro', async ({ page, baseURL }) => {
  await darPermiso(page);
  const otra = `/clases/${ajena.course.id}/tareas/${ajena.work[0]?.work.id}/descarga`;
  expect((await page.goto(otra))?.status()).toBe(404);
  const suyo = await page.request.post(`${otra}/T01-A01?/revisar`, { form: {}, headers: { origin: baseURL ?? '' } });
  expect(suyo.status()).toBe(404);
  for (const accion of ['descargar', 'revisar', 'borrar']) {
    const respuesta = await page.request.post(`${otra}?/${accion}`, { form: {}, headers: { origin: baseURL ?? '' } });
    expect(respuesta.status()).toBe(404);
  }
});
