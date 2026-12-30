import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { classroomFalso, type Guardado } from './classroom-falso';
import { clases, conectarComo, docentes } from './cuentas';
import { abrirConExtension } from './navegador-extension';

// La extensión de verdad, compilada para la dirección de los tests, contra un Classroom inventado.
const cuenta = docentes[2];
const clase = clases.find((c) => c.teacherId === cuenta?.id);
const tarea = clase?.work[0];
if (!cuenta || !clase || !tarea?.rubric) throw new Error('Faltan clases inventadas');
const { rubric } = tarea;
const ruta = `/clases/${clase.course.id}/tareas/${tarea.work.id}`;
const nombres = new Map(clase.students.map((s) => [s.id, s.fullName]));

let extension: Awaited<ReturnType<typeof abrirConExtension>>;
let contexto: BrowserContext;
let guardado: Map<string, Guardado>;
test.beforeAll(async ({ baseURL }) => {
  extension = await abrirConExtension(baseURL ?? '');
  contexto = extension.contexto;
  guardado = await classroomFalso(contexto, { nombres, rubrica: rubric });
});
test.afterAll(async () => {
  await extension?.cerrar();
});

async function validar(page: Page, cuantos: number) {
  await page.goto(`${ruta}/descarga`);
  await page.getByRole('link', { name: 'Dar permiso para leer Drive' }).click();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await page.getByRole('button', { name: 'Descargar' }).click();
  await expect(page.getByRole('status')).toContainText('Entregas revisadas');
  await page.goto(`${ruta}/correccion`);
  await page.locator('tbody a').first().click();
  for (let i = 0; i < cuantos; i++) {
    const titulo = page.getByRole('heading', { level: 1 });
    await expect(titulo).toContainText('Revisar');
    const antes = await titulo.textContent();
    for (const { title } of rubric.criteria)
      await page.getByRole('group', { name: title }).getByRole('radio').first().check();
    await page.getByRole('group', { name: 'Contenido' }).getByLabel('Puntos exactos (opcional)').fill('2,5');
    await page.getByLabel('Otra nota (opcional)').fill(i === 0 ? '' : '7');
    await page.getByRole('button', { name: 'Validar y seguir' }).click();
    await expect(titulo).not.toHaveText(antes ?? '');
  }
}

test('de lo validado al borrador de Classroom, sin devolver nada', async () => {
  test.setTimeout(90_000);
  const page = await contexto.newPage();
  await conectarComo(page, cuenta);
  await validar(page, 2);
  await page.goto(`${ruta}/devolucion`);
  // Primero, el borrador: hasta que no esté en Classroom no hay nada que devolver.
  await expect(page.getByRole('button', { name: 'Rellenar en Classroom (2)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Devolver en Classroom' })).toHaveCount(0);

  const [classroom] = await Promise.all([
    contexto.waitForEvent('page'),
    page.getByRole('button', { name: 'Rellenar en Classroom (2)' }).click(),
  ]);
  const panel = classroom.locator('#saerta-panel');
  // La extensión abre la pestaña antes de que la simulación la atienda: sin red falla, y se recarga.
  await classroom.waitForLoadState();
  await classroom.reload();
  await expect(panel).toBeAttached();
  // El panel va aislado de la página: se maneja con el teclado, como haría una persona.
  const pulsar = async (saltos = 1) => {
    await classroom.locator('#devolver').focus();
    for (let i = 0; i < saltos; i++) await classroom.keyboard.press('Tab');
    await classroom.keyboard.press('Enter');
  };
  const alumno = () => new URL(classroom.url()).pathname.split('/').pop() ?? '';
  const primero = alumno();
  expect(guardado.size).toBe(0);
  await pulsar();
  const rubrica = { contenido: '2,5', organizacion: '3', ortografia: '2', puntualidad: '1' };
  await expect.poll(() => guardado.get(primero), { timeout: 15_000 }).toMatchObject(rubrica);

  // La app se entera y vuelve a comprobar.
  await expect(page.getByText('Comprobado ahora con Classroom.')).toBeVisible();

  // Al siguiente, desde el panel. Allí ya hay algo puesto y se sustituye solo al pulsar.
  const siguiente = [...nombres.keys()].filter((id) => id !== primero);
  for (const id of siguiente) guardado.set(id, { nota: '1' });
  await pulsar();
  await expect.poll(alumno).not.toBe(primero);
  const segundo = alumno();
  await expect(panel).toBeAttached();
  expect(guardado.get(segundo)).toEqual({ nota: '1' });
  await pulsar();
  await expect.poll(() => guardado.get(segundo)?.['nota'], { timeout: 15_000 }).toMatch(/^(8,5|7)$/);
  await expect.poll(() => guardado.get(segundo)).toMatchObject(rubrica);
  expect([guardado.get(primero)?.['nota'], guardado.get(segundo)?.['nota']].sort()).toEqual(['7', '8,5']);

  // Los demás, intactos; y nadie devuelto.
  for (const id of siguiente.filter((i) => i !== segundo)) expect(guardado.get(id)).toEqual({ nota: '1' });
  await expect(classroom).toHaveTitle('Classroom inventado');

  // No quedan más: «Volver a SaerTa» cierra el panel y deja las dos pestañas.
  const pestanas = contexto.pages().length;
  // Tras guardar la nota aún repasa que todo se ha recogido; hasta entonces no hay botón.
  await expect(async () => {
    await classroom.waitForTimeout(1500);
    await pulsar();
    await expect(panel).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  expect(contexto.pages()).toHaveLength(pestanas);
  await classroom.waitForTimeout(1000);
  await expect(panel).toHaveCount(0);
  // Al recargar vuelve a salir. La X, después de «Volver a SaerTa», solo lo cierra.
  await classroom.reload();
  await expect(panel).toBeAttached();
  await pulsar(2);
  await expect(panel).toHaveCount(0);
  expect(contexto.pages()).toHaveLength(pestanas);
  // Si SaerTa ya no está abierta en esa página, se abre.
  await page.goto('/clases');
  await classroom.reload();
  await expect(panel).toBeAttached();
  const [vuelta] = await Promise.all([contexto.waitForEvent('page'), pulsar()]);
  await expect(vuelta).toHaveURL(/\/devolucion$/);
  // Otro envío con pestañas de Classroom ya abiertas: va en una nueva, y las viejas enseñan lo de ahora.
  guardado.set(primero, { nota: '1' });
  guardado.set(segundo, { nota: '1' });
  await vuelta.reload();
  const [nueva] = await Promise.all([
    contexto.waitForEvent('page'),
    vuelta.getByRole('button', { name: /^Rellenar en Classroom/ }).click(),
  ]);
  await nueva.waitForLoadState();
  await nueva.reload();
  await expect(nueva.locator('#saerta-panel')).toBeAttached();
  await expect(panel).toHaveCount(0);
  await classroom.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(panel).toBeAttached();
  await nueva.locator('#devolver').focus();
  await nueva.keyboard.press('Tab');
  await nueva.keyboard.press('Enter');
  const enNueva = new URL(nueva.url()).pathname.split('/').pop() ?? '';
  await expect.poll(() => guardado.get(enNueva), { timeout: 15_000 }).toMatchObject(rubrica);
  await nueva.close();
  await vuelta.close();

  // En la entrega de quien no se ha validado, la extensión no aparece.
  const otro = siguiente.find((id) => id !== segundo) ?? '';
  await classroom.goto(classroom.url().replace(segundo, otro));
  await classroom.waitForTimeout(1500);
  await expect(panel).toHaveCount(0);
});

test('tras pasar por todos sin rellenar, se puede volver a SaerTa', async () => {
  const page = await contexto.newPage();
  await page.goto(`${ruta}/devolucion`);
  for (const id of nombres.keys()) guardado.set(id, { nota: '1' });
  const [classroom] = await Promise.all([
    contexto.waitForEvent('page'),
    page.getByRole('button', { name: 'Rellenar en Classroom (2)' }).click(),
  ]);
  const panel = classroom.locator('#saerta-panel');
  await classroom.waitForLoadState();
  await classroom.reload();
  await expect(panel).toBeAttached();
  const pulsar = async (saltos: number) => {
    await classroom.locator('#devolver').focus();
    for (let i = 0; i < saltos; i++) await classroom.keyboard.press('Tab');
    await classroom.keyboard.press('Enter');
  };
  const primera = classroom.url();
  // Con el teclado: rellenar, siguiente y la X.
  await pulsar(2);
  await expect.poll(() => classroom.url()).not.toBe(primera);
  await expect(panel).toBeAttached();
  // En el último, detrás de «Siguiente» está «Volver a SaerTa»: trae su pestaña y cierra el panel.
  await pulsar(3);
  await expect(panel).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe('visible');
  await classroom.waitForTimeout(1000);
  await expect(panel).toHaveCount(0);
  expect([...guardado.values()].every((uno) => Object.keys(uno).length === 1 && uno['nota'] === '1')).toBe(true);
  await classroom.close();
  await page.close();
});

test('al recargar la extensión, las pestañas abiertas se paran sin errores', async () => {
  const errores: string[] = [];
  const classroom = await contexto.newPage();
  // Lo de la extensión no llega a `pageerror`: se escucha al propio Chrome.
  const cdp = await contexto.newCDPSession(classroom);
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: e }) => errores.push(e.exception?.description ?? e.text));
  const abierta = contexto.pages().find((p) => p.url().includes('classroom.google.com'));
  if (!abierta) throw new Error('Falta la pestaña de Classroom del test anterior');
  // La última entrega rellenada sigue en la memoria de la extensión.
  const alumno = [...guardado.keys()][0] ?? '';
  await classroom.goto(abierta.url().replace(/[^/]+$/, alumno));
  await expect(classroom.locator('#saerta-panel')).toBeAttached();
  const [trabajador] = contexto.serviceWorkers();
  await trabajador?.evaluate('chrome.runtime.reload()').catch(() => {});
  // Volver a la pestaña hace que pregunte a la extensión, que ya no está.
  for (let i = 0; i < 3; i++) {
    await classroom.waitForTimeout(1000);
    await classroom.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  }
  await classroom.waitForTimeout(500);
  expect(errores).toEqual([]);
  // El panel sigue, con el aviso y la X.
  await classroom.locator('#devolver').focus();
  await classroom.keyboard.press('Tab');
  await classroom.keyboard.press('Enter');
  await expect(classroom.locator('#saerta-panel')).toHaveCount(0);
});
