import { expect, test } from '@playwright/test';
import { clases, conectarComo, docente, docentes, entrarComo } from './cuentas';

const mias = clases.filter((c) => c.teacherId === docente.id);
const ajena = clases.find((c) => c.teacherId === docentes[1]?.id);
const clase = mias[0];
const tarea = clase?.work.find((w) => w.rubric);
if (!clase || !tarea || !ajena) throw new Error('Faltan clases inventadas');
const rutaTarea = `/clases/${clase.course.id}/tareas/${tarea.work.id}`;

test('de Mis clases a las entregas de una tarea con rúbrica', async ({ page }) => {
  await conectarComo(page, docente);
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(mias.length);
  await page.getByRole('listitem').filter({ hasText: clase.course.section }).getByRole('link').click();

  await expect(page.getByRole('link', { name: 'Carpeta de la clase en Drive' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Dónde estás' }).getByRole('link', { name: 'Mis clases' }),
  ).toHaveText(/^<\sMis clases$/);
  const pendientes = tarea.submissions.filter((s) => s.status === 'turnedIn').length;
  const fila = page.getByRole('listitem').filter({ hasText: tarea.work.title });
  await expect(fila).toContainText(`${pendientes} entregada`);
  await fila.getByRole('link').click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tarea.work.title);
  await page.getByText('Materiales', { exact: true }).click();
  await expect(page.getByRole('link', { name: /^Plantilla del comentario/ })).toBeVisible();
  // Sin ningún comentario, la columna no aparece.
  await expect(page.getByRole('columnheader', { name: 'Comentario' })).toHaveCount(0);
  await page.getByText('Rúbrica (10 puntos)').click();
  await expect(page.getByRole('heading', { name: 'Ortografía' })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(clase.students.length);
});

test('el retraso se ve con el reloj y cuánto, y sin nota la casilla queda vacía', async ({ page }) => {
  await conectarComo(page, docente);
  await page.goto(rutaTarea);
  const retraso = page.locator('.state-late').first();
  await expect(retraso).toHaveText(/^\s*Con retraso: 2 días y 3 h\s*$/);
  await expect(retraso.getByText('Con retraso')).toHaveClass('visually-hidden');
  await expect(page.getByRole('row').filter({ hasText: 'Sin entregar' }).first().getByRole('cell').nth(2)).toHaveText(
    '',
  );
});

test('en ancho se ve el nombre del adjunto; en un móvil, solo su formato', async ({ page }) => {
  await conectarComo(page, docente);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(rutaTarea);
  const adjunto = page.locator('.resources.compact').first().getByRole('link');
  await expect(adjunto.locator('.short-name')).toBeHidden();
  expect((await adjunto.locator('.full-name').boundingBox())?.width).toBeGreaterThan(100);
  expect((await page.getByRole('table').boundingBox())?.width).toBeGreaterThan(1300);

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(adjunto.locator('.short-name')).toHaveText('Archivo');
  expect((await adjunto.locator('.full-name').boundingBox())?.width).toBe(1);
  // Quien usa lector de pantalla sigue oyendo el nombre entero.
  await expect(adjunto).toHaveAccessibleName(/^Archivo .+ - Plantilla del comentario/);
});

test('los filtros enseñan solo las entregas de ese estado', async ({ page }) => {
  await conectarComo(page, docente);
  await page.goto(rutaTarea);
  const sinEntregar = tarea.submissions.filter((s) => s.status === 'missing').length;
  const filtro = page.getByRole('link', { name: `Sin entregar (${sinEntregar})` });
  await filtro.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  const peticiones: string[] = [];
  page.on('request', (r) => peticiones.push(r.url()));
  const antes = await page.evaluate(() => window.scrollY);
  await filtro.click();
  await expect(page).toHaveURL(/estado=sin-entregar$/);
  await expect(filtro).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('tbody tr')).toHaveCount(sinEntregar);
  // En el sitio: ni peticiones ni salto.
  expect(peticiones).toEqual([]);
  expect(await page.evaluate(() => window.scrollY)).toBe(antes);
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(sinEntregar);
  await page.getByRole('link', { name: /^Todas/ }).click();
  await expect(page.locator('tbody tr')).toHaveCount(clase.students.length);
});

test('las instrucciones, plegadas; corregir, solo después de descargar', async ({ page }) => {
  await conectarComo(page, docente);
  await page.goto(rutaTarea);
  const texto = page.locator('.instructions .description');
  await expect(texto).toBeHidden();
  await page.getByText('Instrucciones', { exact: true }).click();
  await expect(texto).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir en Classroom' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Entregas en Drive/ })).toHaveAttribute(
    'href',
    /^https:\/\/drive\.google\.com\//,
  );

  // Los cuatro estados de Classroom, y debajo lo que haya que añadir.
  const entrega = (texto: string) => page.locator('.delivery').filter({ hasText: texto });
  await expect(entrega('Anulada').first()).toContainText('Sin entregar');
  await expect(page.getByRole('link', { name: /^Asignadas/ })).toHaveCount(0);
});

test('sin fecha de entrega, quien no ha entregado aún está a tiempo', async ({ page }) => {
  const sinFecha = clase.work[3];
  if (!sinFecha) throw new Error('Falta la tarea sin fecha');
  await conectarComo(page, docente);
  await page.goto(`/clases/${clase.course.id}/tareas/${sinFecha.work.id}`);
  const cuantos = sinFecha.submissions.filter((s) => s.status === 'missing').length;
  await page.getByRole('link', { name: `Asignadas (${cuantos})` }).click();
  await expect(page.locator('tbody tr')).toHaveCount(cuantos);
  await expect(page.locator('.state-assigned')).toHaveCount(cuantos);
});

test('no puedo ver lo de otro: una clase ajena da el mismo 404 que una inexistente', async ({ page }) => {
  await conectarComo(page, docente);
  for (const id of [ajena.course.id, 'inexistente']) {
    for (const ruta of [`/clases/${id}`, `/clases/${id}/tareas/${ajena.work[0]?.work.id}`]) {
      const respuesta = await page.goto(ruta);
      expect(respuesta?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página no encontrada');
    }
  }
});

test('al conectar se vuelve a la página que se quería ver', async ({ page }) => {
  await entrarComo(page, docente);
  await page.goto(rutaTarea);
  await page.getByRole('link', { name: 'Conectar con Classroom' }).click();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await expect(page).toHaveURL(new RegExp(`${rutaTarea}$`));
});

test('denegar el permiso lo explica, no conecta y no insiste', async ({ page }) => {
  await entrarComo(page, docente);
  await page.getByRole('link', { name: 'Conectar con Classroom' }).click();
  await page.getByRole('button', { name: 'Denegar' }).click();
  await expect(page.getByRole('alert')).toContainText('Sin todos los permisos');
  await page.goto('/clases');
  await expect(page).toHaveURL(/\/classroom\/conectar/);
});

test('salir olvida el permiso; al volver a entrar se conecta sin explicarlo otra vez', async ({ page }) => {
  await conectarComo(page, docente);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByRole('link', { name: 'Entrar con Google' }).click();
  await page.getByRole('button', { name: docente.email }).click();
  // Directo a Google, que con el permiso ya dado no preguntaría.
  await expect(page.getByRole('heading', { name: 'Permiso de Classroom' })).toBeVisible();
});

test('sin permiso vigente, un enlace de la app también lleva a Google', async ({ page, baseURL }) => {
  await entrarComo(page, docente);
  await page.goto('/classroom/conectar?motivo=error');
  await page.context().addCookies([{ name: 'teacher_classroom', value: '1', url: baseURL ?? '', secure: true }]);
  await page.getByRole('link', { name: 'SaerTa' }).click();
  await expect(page.getByRole('heading', { name: 'Permiso de Classroom' })).toBeVisible();
});

test('el permiso de Google nunca llega al navegador', async ({ page }) => {
  await conectarComo(page, docente);
  const html = await (await page.request.get(rutaTarea)).text();
  expect(html).not.toContain('demo-acceso-');
  const cookies = await page.context().cookies();
  expect(cookies.some((c) => c.value.includes('demo-acceso-'))).toBe(false);
});

test('empezar a conectar exige sesión', async ({ request }) => {
  for (const ruta of ['/auth/classroom', '/auth/classroom/callback?code=x&state=y']) {
    const respuesta = await request.get(ruta, { maxRedirects: 0 });
    expect(respuesta.headers()['location']).toBe('/acceso');
  }
});

test('cada tarea lleva el color de cómo está, y no solo el color', async ({ page }) => {
  await conectarComo(page, docente);
  await page.goto(`/clases/${clase.course.id}`);
  const tareas = page.locator('.tasks > li');
  await expect(tareas).toHaveCount(clase.work.length);
  for (const fila of await tareas.all()) {
    const tipo = await fila.getAttribute('class');
    const sinDevolver = await fila.getByText('sin devolver').count();
    if (await fila.getByText('Sin fecha de entrega').count()) expect(tipo).toContain('task-waiting');
    if (tipo?.includes('task-pending')) expect(sinDevolver).toBe(1);
    if (tipo?.includes('task-done')) await expect(fila.getByText('Nada por devolver')).toBeAttached();
  }
});
