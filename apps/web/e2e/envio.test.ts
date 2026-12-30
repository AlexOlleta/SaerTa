import AxeBuilder from '@axe-core/playwright';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { type Alumno, classroomEnvioFalso } from './classroom-envio-falso';
import { clases, conectarComo, docentes } from './cuentas';
import { abrirConExtension } from './navegador-extension';

// Publicar y devolver con la extensión de verdad, contra un Classroom inventado (docs/specs/fase-4c.md).
test.describe.configure({ mode: 'parallel' });
const COMENTARIO = 'Buen trabajo.\nCuida el final.';

/** Una clase con su tarea sin adjuntos, lista para poner notas, y su Classroom inventado. */
async function preparar(
  baseURL: string,
  docente: number,
  elegir: (alumno: (i: number, cambios?: Partial<Alumno>) => Alumno) => Alumno[],
) {
  const cuenta = docentes[docente];
  const clase = clases.filter((c) => c.teacherId === cuenta?.id)[1];
  const oral = clase?.work[3];
  if (!cuenta || !clase || !oral) throw new Error('Faltan clases inventadas');
  // En los datos inventados, uno de cada tres ya tiene un 14 en borrador.
  function alumno(i: number, cambios: Partial<Alumno> = {}): Alumno {
    const uno = clase?.students[i];
    if (!uno) throw new Error('Falta alumnado inventado');
    return { id: uno.id, nombre: uno.fullName, nota: i % 3 === 0 ? 14 : null, entregado: i % 3 === 0, ...cambios };
  }
  const { contexto, cerrar } = await abrirConExtension(baseURL);
  const alumnos = elegir(alumno);
  const envios = await classroomEnvioFalso(contexto, alumnos, 20);
  const page = await contexto.newPage();
  await conectarComo(page, cuenta);
  const ruta = `/clases/${clase.course.id}/tareas/${oral.work.id}`;
  await page.goto(ruta);
  await page.getByRole('button', { name: 'Iniciar correcciones' }).click();
  await expect(page.getByRole('heading', { name: 'Corregir a mano' })).toBeVisible();
  const de = ({ id }: Alumno) => envios.filter((e) => e.alumno === id).map((e) => e.que);
  return { contexto, cerrar, alumnos, envios, page, ruta, de };
}

async function validar(page: Page, ruta: string, { nombre }: Alumno, nota: string, comentario: string) {
  await page.goto(`${ruta}/correccion`);
  const fila = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nombre, exact: true }) });
  await fila.getByRole('link').click();
  await page.getByLabel('Otra nota (opcional)').fill(nota);
  await page.getByRole('textbox', { name: /^Comentario/ }).fill(comentario);
  await page.getByRole('button', { name: 'Validar y seguir' }).click();
  await expect(page.getByText(/validado\.$/)).toBeVisible();
}
/** La extensión abre la pestaña antes de que la simulación la atienda: sin red falla, y se recarga. */
async function enviar(contexto: BrowserContext, page: Page): Promise<Page> {
  const [classroom] = await Promise.all([
    contexto.waitForEvent('page'),
    page.getByRole('button', { name: 'Devolver', exact: true }).click(),
  ]);
  await classroom.waitForLoadState();
  await classroom.reload();
  return classroom;
}
test('cada uno recibe lo que tiene, y una sola vez', async ({ baseURL }) => {
  test.setTimeout(60_000);
  const { contexto, cerrar, alumnos, envios, page, ruta, de } = await preparar(baseURL ?? '', 2, (alumno) => [
    alumno(0),
    alumno(3),
    alumno(1),
    alumno(6, { nota: 9 }),
    alumno(4),
    alumno(9, { otroMarcado: true }),
  ]);
  const [completo, soloNota, soloComentario, cambiado, fuera, ocupado] = alumnos as [
    Alumno,
    Alumno,
    Alumno,
    Alumno,
    Alumno,
    Alumno,
  ];
  await validar(page, ruta, completo, '14', COMENTARIO);
  await validar(page, ruta, soloNota, '14', '');
  await validar(page, ruta, soloComentario, '', 'No consta tu entrega.');
  await validar(page, ruta, cambiado, '14', 'Bien');
  await validar(page, ruta, fuera, '', 'Ahora no.');
  await validar(page, ruta, ocupado, '14', 'Bien');

  await page.goto(`${ruta}/devolucion`);
  // Cada uno sale una vez, en su fase.
  const fase = (nombre: RegExp) => page.getByRole('region', { name: nombre });
  await expect(fase(/^Por poner en borrador/)).toHaveCount(0);
  for (const { nombre } of alumnos) {
    await expect(page.getByRole('article', { name: nombre })).toHaveCount(1);
    await expect(fase(/^Listos para devolver/).getByRole('article', { name: nombre })).toBeVisible();
  }
  // Una línea por persona, que dice lo que lleva y se despliega.
  const ficha = page.getByRole('article', { name: completo.nombre });
  await expect(ficha).toContainText('Coincide con Classroom');
  await expect(ficha.locator('.card-marks')).toHaveText(/Sin rúbrica\s*14\s*Nota: 14\s*Con comentario/);
  await expect(page.getByRole('article', { name: soloComentario.nombre })).toContainText('Sin poner en Classroom');
  await expect(ficha.locator('.comment')).toBeHidden();
  await ficha.getByRole('button', { name: completo.nombre }).first().click();
  await expect(ficha.locator('.comment')).toBeVisible();
  await page.getByRole('button', { name: 'Desplegar todas' }).click();
  await expect(page.getByRole('button', { name: /^Comentario puesto/ })).toHaveCount(5);
  await page.getByRole('button', { name: 'Plegar todas' }).click();
  await expect(ficha.locator('.comment')).toBeHidden();
  // La casilla del título marca y desmarca a todos.
  const todos = page.getByRole('checkbox', { name: 'A quién (marcar todos)' });
  // Lo que solo tiene nota en Classroom también sale, pero sin marcar.
  await expect(todos).toBeChecked({ indeterminate: true });
  await todos.check();
  await todos.uncheck();
  await expect(page.getByRole('button', { name: 'Devolver (0)' })).toBeDisabled();
  await todos.check();
  // La lista no cambia al desmarcar.
  for (const una of await page.getByRole('article').all()) {
    const texto = (await una.textContent()) ?? '';
    if (!alumnos.some((a) => texto.includes(a.nombre))) await una.getByRole('checkbox').uncheck();
  }
  await page.getByRole('checkbox', { name: fuera.nombre }).uncheck();
  await expect(todos).toBeChecked({ indeterminate: true });
  await page.getByRole('button', { name: 'Devolver (5)' }).click();
  const ventana = page.getByRole('dialog');
  // Qué se envía: las dos cosas, si no se dice otra.
  const que = ventana.getByRole('group', { name: 'Qué se envía' });
  const [comentario, nota] = [que.getByLabel('Comentario'), que.getByLabel('Nota')];
  await expect(comentario).toBeChecked();
  await expect(nota).toBeChecked();
  await comentario.uncheck();
  await expect(ventana.getByRole('heading', { name: 'No reciben nada con lo elegido (1)' })).toBeVisible();
  await expect(ventana.getByRole('heading', { name: 'Se va a enviar a 4' })).toBeVisible();
  await nota.uncheck();
  await expect(ventana.getByText('Marca al menos una cosa.')).toBeVisible();
  await expect(ventana.getByRole('button', { name: 'Devolver', exact: true })).toBeDisabled();
  await comentario.check();
  await nota.check();
  // Quitar a alguien en el último momento, y volver a ponerlo.
  await ventana.getByRole('checkbox', { name: completo.nombre }).uncheck();
  await expect(ventana.getByRole('heading', { name: 'Se va a enviar a 4' })).toBeVisible();
  await ventana.getByRole('checkbox', { name: completo.nombre }).check();
  await expect(ventana.getByRole('heading', { name: 'Comentario y nota (3)' })).toBeVisible();
  await expect(ventana.getByRole('heading', { name: 'Solo comentario, sin devolver (1)' })).toBeVisible();
  await expect(ventana.getByRole('heading', { name: 'Solo nota, sin comentario (1)' })).toBeVisible();
  await expect(ventana).not.toContainText(fuera.nombre);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(envios).toEqual([]);
  await enviar(contexto, page);

  await expect(page.getByText('Enviados: 3 de 5.')).toBeVisible({ timeout: 45_000 });
  // Se avisa del que tenía otra nota en Classroom, y a ese no le ha llegado nada.
  await expect(page.getByRole('listitem').filter({ hasText: 'no son las validadas' })).toContainText(cambiado.nombre);
  expect(de(completo)).toEqual(['comentario', 'devolver']);
  expect(envios.find((e) => e.alumno === completo.id)?.texto?.trim()).toBe(COMENTARIO);
  expect(de(soloNota)).toEqual(['devolver']);
  expect(de(soloComentario)).toEqual(['comentario']);
  expect(de(cambiado)).toEqual([]);
  expect(de(fuera)).toEqual([]);
  // Con otra casilla marcada se devolvería también a otro: tampoco sale nada.
  await expect(page.getByRole('listitem').filter({ hasText: 'otras casillas' })).toContainText(ocupado.nombre);
  expect(de(ocupado)).toEqual([]);
  // El que solo tenía comentario ya está, y no se puede volver a enviar.
  await page.getByText(/^Ya enviados \(/).click();
  await expect(page.getByRole('article', { name: soloComentario.nombre })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: soloComentario.nombre })).toHaveCount(0);
  await cerrar();
});

test('a la hora programada sale solo lo que sigue en pie', async ({ baseURL }) => {
  test.setTimeout(60_000);
  const { contexto, cerrar, alumnos, envios, page, ruta, de } = await preparar(baseURL ?? '', 3, (alumno) => [
    alumno(1),
    alumno(2, { entregado: true }),
    alumno(4),
  ]);
  const [bien, entregoDespues, corregido] = alumnos as [Alumno, Alumno, Alumno];
  for (const uno of alumnos) await validar(page, ruta, uno, '', 'No consta tu entrega.');
  await page.goto(`${ruta}/devolucion`);
  const programar = async (segundos: number) => {
    await page.getByRole('button', { name: /^Devolver \(/ }).click();
    const fecha = page.getByLabel('Día y hora');
    if (!(await fecha.isVisible())) await page.getByText('Programar para otra hora').click();
    const hora = new Date(Date.now() + segundos * 1000 - new Date().getTimezoneOffset() * 60_000);
    await page.getByLabel('Día y hora').fill(hora.toISOString().slice(0, 19));
    // Intro en la fecha: programa, no envía.
    await page.getByLabel('Día y hora').press('Enter');
  };
  await programar(-60);
  await expect(page.getByText('Elige una hora que no haya pasado')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await programar(3600);
  await expect(page.getByRole('heading', { name: /^Envío programado/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar la programación' }).click();
  await expect(page.getByText('Programación cancelada.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Envío programado/ })).toHaveCount(0);

  await programar(16);
  await expect(page.getByText('A quién (3)')).toBeVisible();
  await expect(page.getByRole('article', { name: bien.nombre })).toContainText('Programado');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // Se corrige otra vez a uno desde otra pantalla: sale de la tanda.
  const otra = await contexto.newPage();
  await validar(otra, ruta, corregido, '', 'Otra cosa.');
  await otra.close();
  expect(envios).toEqual([]);
  const classroom = await contexto.waitForEvent('page', { timeout: 30_000 });
  await classroom.waitForLoadState();
  await classroom.reload();
  await expect(page.getByText('Enviados: 1 de 2.')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('listitem').filter({ hasText: 'Ha entregado después' })).toContainText(
    entregoDespues.nombre,
  );
  expect(de(bien)).toEqual(['comentario']);
  expect(de(entregoDespues)).toEqual([]);
  expect(de(corregido)).toEqual([]);
  await cerrar();
});

test('si no se sabe si un comentario salió, se para y lo dice el docente', async ({ baseURL }) => {
  test.setTimeout(60_000);
  const { contexto, cerrar, alumnos, page, ruta, de } = await preparar(baseURL ?? '', 1, (alumno) => [
    alumno(1, { mudo: true }),
    alumno(2),
  ]);
  const [mudo, otro] = alumnos as [Alumno, Alumno];
  await validar(page, ruta, mudo, '', 'Habla conmigo.');
  await page.goto(`${ruta}/devolucion`);
  await page.getByRole('button', { name: 'Devolver (1)' }).click();
  await enviar(contexto, page);
  await expect(page.getByText('Enviados: 0 de 1.')).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByRole('region', { name: 'Hay que mirar (1)' }).getByRole('article', { name: mudo.nombre }),
  ).toBeVisible();
  await expect(page.getByRole('checkbox', { name: mudo.nombre })).toHaveCount(0);
  await expect(page.getByText('No se sabe si el comentario llegó a publicarse')).toBeVisible();
  expect(de(mudo)).toEqual(['comentario']);
  expect(de(otro)).toEqual([]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: `Sí se publicó ${mudo.nombre}` }).click();
  await expect(page.getByText('Anotado.')).toBeVisible();
  await expect(page.getByText('No se sabe si el comentario llegó a publicarse')).toHaveCount(0);
  await expect(page.getByText('Ya enviados (1)')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: mudo.nombre })).toHaveCount(0);
  await cerrar();
});

test('a quien no tiene la nota en borrador se le puede enviar solo el comentario', async ({ baseURL }) => {
  test.setTimeout(60_000);
  const { contexto, cerrar, alumnos, page, ruta, de } = await preparar(baseURL ?? '', 0, (alumno) => [
    alumno(1),
    alumno(2),
  ]);
  const [uno, otro] = alumnos as [Alumno, Alumno];
  for (const alumno of alumnos) await validar(page, ruta, alumno, '12', 'Repasa el final.');
  await page.goto(`${ruta}/devolucion`);
  const borrador = page.getByRole('region', { name: 'Por poner en borrador (2)' });
  await expect(borrador.getByRole('button', { name: 'Rellenar en Classroom (2)' })).toBeVisible();
  // Vienen todos marcados; quien se desmarca no va en ninguno de los dos botones.
  const suya = borrador.getByRole('checkbox', { name: otro.nombre, exact: true });
  await expect(borrador.getByRole('checkbox', { checked: true })).toHaveCount(3);
  await suya.uncheck();
  await expect(borrador.getByRole('button', { name: 'Rellenar en Classroom (1)' })).toBeVisible();
  await expect(borrador.getByRole('button', { name: 'Enviar solo el comentario (1)' })).toBeVisible();
  // El lápiz y la nube ocupan el mismo hueco: quedan en columna.
  const lapiz = await borrador.locator('.card-tools .icon-link').nth(1).boundingBox();
  const nube = await page.locator('.from-classroom').first().boundingBox();
  expect([nube?.x, nube?.width]).toEqual([lapiz?.x, lapiz?.width]);
  await borrador.getByRole('checkbox', { name: uno.nombre, exact: true }).uncheck();
  await expect(borrador.getByRole('button', { name: 'Rellenar en Classroom (0)' })).toBeDisabled();
  await borrador.getByRole('checkbox', { name: /marcar todos/ }).check();
  await borrador.getByRole('button', { name: 'Enviar solo el comentario (2)' }).click();
  const ventana = page.getByRole('dialog');
  await expect(ventana.getByRole('heading', { name: 'Solo comentario, sin devolver (2)' })).toBeVisible();
  await expect(ventana.getByRole('group', { name: 'Qué se envía' })).toHaveCount(0);
  await ventana.getByRole('checkbox', { name: otro.nombre }).uncheck();
  await enviar(contexto, page);
  await expect(page.getByText('Enviados: 1 de 1.')).toBeVisible({ timeout: 30_000 });
  expect(de(uno)).toEqual(['comentario']);
  expect(de(otro)).toEqual([]);
  // Le sigue faltando la nota: no se da por acabado.
  await expect(borrador.getByRole('article', { name: uno.nombre })).toBeVisible();
  await expect(borrador.getByRole('button', { name: 'Enviar solo el comentario (1)' })).toBeVisible();
  await cerrar();
});
