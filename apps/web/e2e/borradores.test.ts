import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { type Alumno, classroomEnvioFalso } from './classroom-envio-falso';
import { clases, conectarComo, docentes } from './cuentas';
import { abrirConExtension } from './navegador-extension';

// De las notas en borrador de Classroom a devolverlas, sin pasar por la corrección (ADR 0013).
const cuenta = docentes[0];
const clase = clases.filter((c) => c.teacherId === cuenta?.id)[1];
const oral = clase?.work[3];
if (!cuenta || !clase || !oral) throw new Error('Faltan clases inventadas');
const ruta = `/clases/${clase.course.id}/tareas/${oral.work.id}`;

test('de las entregas a devolver lo que ya tiene nota en borrador', async ({ baseURL }) => {
  test.setTimeout(60_000);
  const { contexto, cerrar } = await abrirConExtension(baseURL ?? '');
  const alumnos = clase.students.flatMap((uno, i): Alumno[] =>
    i % 3 === 0 ? [{ id: uno.id, nombre: uno.fullName, nota: 14, entregado: true }] : [],
  );
  const envios = await classroomEnvioFalso(contexto, alumnos, 20);
  const page = await contexto.newPage();
  await conectarComo(page, cuenta);
  await page.goto(ruta);
  await expect(page.getByRole('button', { name: 'Iniciar correcciones' })).toBeVisible();
  await page.getByRole('button', { name: `Publicar borradores (${alumnos.length})` }).click();

  await expect(page).toHaveURL(`${ruta}/devolucion`);
  await expect(page.getByRole('heading', { name: `Listos para devolver (${alumnos.length})` })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(alumnos.length);
  await expect(page.getByRole('checkbox', { name: 'A quién (marcar todos)' })).toBeChecked();
  // Una nube en el hueco del lápiz: la nota no es de la app y aquí no se edita.
  const ficha = page.getByRole('article').first();
  await expect(ficha.getByTitle('Puesta en Classroom')).toBeVisible();
  await expect(ficha.getByRole('link', { name: /^Cambiar la corrección de/ })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Lo que ya estaba devuelto en Classroom también se ve, plegado y sin casilla.
  const devueltas = oral.submissions.filter((s) => s.status === 'returned' && s.assignedGrade !== null).length;
  await expect(page.getByText(`Ya enviados (${devueltas})`)).toHaveCount(devueltas > 0 ? 1 : 0);

  // Solo a uno: los demás se quedan como están.
  const [elegido] = alumnos as [Alumno];
  await page.getByRole('checkbox', { name: 'A quién (marcar todos)' }).uncheck();
  await page.getByRole('checkbox', { name: elegido.nombre }).check();
  await page.getByRole('button', { name: 'Devolver (1)' }).click();
  await expect(page.getByRole('dialog')).toContainText(elegido.nombre);
  await expect(page.getByRole('dialog')).toContainText('Nota: 14');
  // Sin comentarios no hay nada que elegir.
  await expect(page.getByRole('group', { name: 'Qué se envía' })).toHaveCount(0);
  expect(envios).toEqual([]);
  const [classroom] = await Promise.all([
    contexto.waitForEvent('page'),
    page.getByRole('button', { name: 'Devolver', exact: true }).click(),
  ]);
  await classroom.waitForLoadState();
  await classroom.reload();
  await expect(page.getByText('Enviados: 1 de 1.')).toBeVisible({ timeout: 30_000 });
  expect(envios.map((e) => [e.alumno, e.que])).toEqual([[elegido.id, 'devolver']]);
  await cerrar();
});

test('sin notas en borrador no se ofrece publicarlas', async ({ page }) => {
  const sin = clase.work.find((w) => w.work.maxPoints === null);
  if (!sin) throw new Error('Falta una tarea sin calificación');
  await conectarComo(page, cuenta);
  await page.goto(`/clases/${clase.course.id}/tareas/${sin.work.id}`);
  await expect(page.getByRole('button', { name: 'Iniciar correcciones' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Publicar borradores/ })).toHaveCount(0);
});

test('si hay rúbrica puesta, se ve que va con la nota', async ({ baseURL }) => {
  const [caso] = clases.flatMap(({ teacherId, course, work }) =>
    work.flatMap(({ work: { id }, submissions }) =>
      submissions.some((s) => s.status === 'turnedIn' && s.rubricGrades.length > 0) ? [{ teacherId, course, id }] : [],
    ),
  );
  const docente = docentes.find((d) => d.id === caso?.teacherId);
  if (!caso || !docente) throw new Error('Falta una tarea con rúbrica en borrador');
  const { contexto, cerrar } = await abrirConExtension(baseURL ?? '');
  const page = await contexto.newPage();
  await conectarComo(page, docente);
  await page.goto(`/clases/${caso.course.id}/tareas/${caso.id}`);
  await page.getByRole('button', { name: /^Publicar borradores/ }).click();
  await expect(page.getByRole('article').first().locator('.card-marks')).toContainText('Con rúbrica');
  await cerrar();
});
