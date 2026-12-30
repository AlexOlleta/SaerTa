import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { clases, conectarComo, docentes } from './cuentas';

// Otro docente, para no compartir correcciones con el resto de tests.
const cuenta = docentes[3];
const clase = clases.find((c) => c.teacherId === cuenta?.id);
const tarea = clase?.work[0];
if (!cuenta || !clase || !tarea?.rubric) throw new Error('Faltan clases inventadas');
const { rubric } = tarea;
const ruta = `/clases/${clase.course.id}/tareas/${tarea.work.id}`;

const sinFallos = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

/** La barra entre el trabajo y la corrección: con ratón, con teclado y sin guardar nada. */
async function repartir(page: Page) {
  const barra = page.getByRole('separator', { name: 'Ancho del trabajo' });
  const trabajo = page.getByRole('region', { name: 'Trabajo', exact: true });
  const ancho = async () => (await trabajo.boundingBox())?.width ?? 0;
  const inicial = await ancho();
  const caja = await barra.boundingBox();
  if (!caja) throw new Error('Falta la barra');
  const [x, y] = [caja.x + caja.width / 2, caja.y + 50];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y, { steps: 4 });
  await page.mouse.up();
  expect(Math.abs((await ancho()) - inicial - 120)).toBeLessThan(2);
  await page.mouse.move(x, y);
  expect(Math.abs((await ancho()) - inicial - 120)).toBeLessThan(2);
  await barra.press('Home');
  await expect(barra).toHaveAttribute('aria-valuenow', '25');
  await barra.press('ArrowLeft');
  await expect(barra).toHaveAttribute('aria-valuenow', '25');
  await barra.press('ArrowRight');
  await expect(barra).toHaveAttribute('aria-valuenow', '30');
  await sinFallos(page);
  await barra.dblclick();
  expect(await ancho()).toBe(inicial);
  await barra.press('End');
  await page.reload();
  await expect(barra).toHaveAttribute('aria-valuenow', '50');
  expect(await ancho()).toBe(inicial);
}

test('de la descarga a la corrección validada', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await conectarComo(page, cuenta);
  // Un solo botón: empieza por el primer paso y después vuelve a donde se quedó.
  const paso = (nombre: string) =>
    page.getByRole('navigation', { name: 'Pasos de la corrección' }).getByRole('listitem').filter({ hasText: nombre });
  await page.goto(ruta);
  await page.getByRole('button', { name: 'Iniciar correcciones' }).click();
  await expect(page).toHaveURL(/\/descarga$/);
  await expect(paso('Descargar').getByRole('link')).toHaveAttribute('aria-current', 'step');
  await expect(paso('Validar').getByRole('link')).toHaveCount(0);
  await sinFallos(page);
  await page.getByRole('link', { name: 'Dar permiso para leer Drive' }).click();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await page.getByLabel(/Incluir también las devueltas/).check();
  await page.getByRole('button', { name: 'Descargar' }).click();
  await expect(page.getByRole('status')).toContainText('Entregas revisadas');
  await expect(paso('Descargar')).toHaveClass(/full/);
  await expect(page.getByRole('link', { name: 'Siguiente: validar' })).toBeVisible();
  await page.goto(ruta);
  await page.getByRole('button', { name: 'Continuar correcciones' }).click();
  await expect(page).toHaveURL(/\/correccion$/);

  // El texto para la IA: con puntualidad y sin nombres.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Validar');
  await expect(page.getByRole('columnheader', { name: 'Adjuntos' }).first()).toBeVisible();
  for (const casilla of await page.getByRole('checkbox').all()) await casilla.check();
  await expect(page.getByText(/^Marcados: [1-9]\d*\. Adjuntos que subir a la IA: \d+\.$/)).toBeVisible();
  const [alguien] = clase.students;
  await page.getByText('Añadir instrucciones o contexto para la IA').click();
  await page.getByLabel('Instrucciones para la IA (opcional)').fill(`Valora las ideas. Ojo con ${alguien?.fullName}.`);
  // Mientras trabaja: ocupado, sin perder el foco y sin enviarse dos veces.
  const preparar = page.getByRole('button', { name: 'Preparar el texto para la IA' });
  let envios = 0;
  let seguir = () => {};
  const espera = new Promise<void>((resolve) => {
    seguir = resolve;
  });
  await page.route('**/correccion?/preparar', async (envio) => {
    envios += 1;
    await espera;
    await envio.continue();
  });
  await preparar.click();
  await expect(preparar).toBeDisabled();
  await expect(preparar.locator('.spinner')).toBeVisible();
  await expect(preparar).toBeFocused();
  await page.keyboard.press('Enter');
  seguir();
  await expect(preparar).toBeEnabled();
  await expect(preparar.locator('.spinner')).toHaveCount(0);
  expect(envios).toBe(1);
  await page.getByRole('button', { name: 'Copiar el texto' }).click();
  await expect(page.getByText('Texto copiado.')).toBeVisible();
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain('Entrega: a tiempo.');
  // Lo añadido va en el texto y se queda guardado, con el código en vez del nombre.
  expect(texto).toMatch(/Valora las ideas\. Ojo con \[T\d{2}-A\d{2}\]\./);
  await expect(page.getByLabel('Instrucciones para la IA (opcional)')).toHaveValue(/Ojo con \[T\d{2}-A\d{2}\]\.$/);
  for (const { fullName } of clase.students) expect(texto).not.toContain(fullName);
  await sinFallos(page);

  // La respuesta: niveles para el primero y un guion que no debe ejecutarse.
  const codigos = [...texto.matchAll(/<trabajo codigo="([^"]+)">/g)].map((m) => m[1] ?? '');
  const [primero = '', segundo = ''] = codigos;
  const criterios = rubric.criteria.map((c) => ({
    criterio: c.id,
    nivel: c.levels[0]?.id,
    motivo: 'Se ve en el texto',
  }));
  const comentario = 'Buen comienzo <script>alert(1)</script>';
  await page.getByLabel('Respuesta de la IA').fill('No sé');
  await page.getByRole('button', { name: 'Leer la respuesta' }).click();
  await expect(page.getByRole('alert')).toContainText('No se encuentra la propuesta');
  const respuesta = JSON.stringify({ trabajos: [{ codigo: primero, criterios, comentario, nota: 3 }] });
  await page.getByLabel('Respuesta de la IA').fill(`Claro:\n\`\`\`json\n${respuesta}\n\`\`\``);
  await page.getByRole('button', { name: 'Leer la respuesta' }).click();
  await expect(page.getByText('Propuestas guardadas: 1.')).toBeInViewport();
  const boton = await page.getByRole('button', { name: 'Leer la respuesta' }).boundingBox();
  const cuadro = await page.locator('.notice', { hasText: 'Propuestas guardadas' }).boundingBox();
  expect((cuadro?.y ?? 0) - (boton?.y ?? 0) - (boton?.height ?? 0)).toBeGreaterThanOrEqual(12);
  await expect(page.getByRole('link', { name: 'Empezar a revisar' })).toBeVisible();

  // Revisar: se cambia un nivel, la nota se recalcula y se valida.
  await page.getByRole('link', { name: `Revisar ${primero}` }).click();
  await expect(page.getByText('Nota según la rúbrica: 10')).toBeVisible();
  const instrucciones = page.getByText('escribe un comentario de una página');
  await expect(instrucciones).toBeHidden();
  await page.getByText('Instrucciones', { exact: true }).click();
  await expect(instrucciones).toBeVisible();
  await expect(page.getByText('Propuesto por la IA')).toHaveCount(rubric.criteria.length);
  await repartir(page);
  await sinFallos(page);
  await page
    .getByRole('group', { name: 'Puntualidad' })
    .getByRole('radio', { name: /Con retraso/ })
    .check();
  await expect(page.getByText('Nota según la rúbrica: 9')).toBeVisible();
  // Puntos exactos: ganan al nivel, avisan si se pasan y se quitan al elegir otro nivel.
  const puntualidad = page.getByRole('group', { name: 'Puntualidad' });
  const exactos = puntualidad.getByLabel('Puntos exactos (opcional)');
  await exactos.fill('1,5');
  await expect(exactos).toHaveAttribute('aria-invalid', 'true');
  await exactos.fill('0,5');
  await expect(page.getByText('Nota según la rúbrica: 9,5')).toBeVisible();
  await puntualidad.getByRole('radio', { name: /A tiempo/ }).check();
  await expect(exactos).toHaveValue('');
  await expect(page.getByText('Nota según la rúbrica: 10')).toBeVisible();
  // Desmarcar: un criterio, sin perder el foco, y toda la rúbrica.
  await puntualidad.getByRole('button', { name: 'Desmarcar Puntualidad' }).click();
  await expect(puntualidad.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(puntualidad.getByRole('radio').first()).toBeFocused();
  await expect(page.getByText(/^Nota según la rúbrica: \d/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Desmarcar toda la rúbrica' }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  // Así vale un comentario solo, y al volver sigue sin marcas aunque la IA las propusiera.
  await page.getByRole('button', { name: 'Validar y seguir' }).click();
  await expect(page.getByText(`${primero} validado.`)).toBeVisible();
  await page.goto(`${ruta}/correccion/${primero}`);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  for (const { id } of rubric.criteria) await page.locator(`input[name="nivel-${id}"]`).first().check();
  await expect(page.getByText('Nota según la rúbrica: 10')).toBeVisible();
  await exactos.fill('0,5');
  const casilla = page.getByLabel('Comentario para el alumno o la alumna');
  await expect(casilla).toHaveValue(comentario);
  await casilla.fill(`Mejor que ${segundo}`);
  await page.getByRole('button', { name: 'Validar y seguir' }).click();
  await expect(page.getByRole('alert')).toContainText('menciona un código');
  await casilla.fill('Buen comienzo');
  await page.getByRole('button', { name: 'Validar y seguir' }).click();

  // Pasa al siguiente, que no tiene propuesta ni arrastra nada del anterior.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Revisar ${segundo}`);
  await expect(page.getByText(`${primero} validado.`)).toBeVisible();
  await expect(page.getByText('Sin propuesta de la IA')).toBeVisible();
  await expect(page.getByLabel('Comentario para el alumno o la alumna')).toHaveValue('');
  await page.goto(`${ruta}/correccion/${primero}`);
  await expect(exactos).toHaveValue('0,5');
  await page.goto(`${ruta}/correccion`);
  await expect(page.locator('tbody tr').filter({ hasText: primero })).toContainText('Validado · nota 9,5');
  // El comentario validado sale también en la lista de la tarea.
  await page.goto(ruta);
  await expect(page.getByRole('columnheader', { name: 'Comentario' })).toBeVisible();
  await expect(page.locator('td.comment').filter({ hasText: 'Buen comienzo' })).toContainText('Sin publicar');
  await sinFallos(page);
  await page.goto(`${ruta}/correccion`);

  // Publicar: solo lo validado, con copia y marca.
  await expect(paso('Validar')).toContainText('1 de ');
  await expect(page.getByText(/^Trabajos validados: 1\/\d+/)).toBeVisible();
  await page.getByRole('link', { name: 'Siguiente: publicar' }).click();
  await expect(paso('Publicar')).toContainText('0 de ');
  // Los códigos van al azar: el primero puede estar ya devuelto con otra nota (hay que mirarlo) o no.
  // Las que solo tienen nota en Classroom salen en otra fase: esas no se cambian desde aquí.
  const suFase = /^(Hay que mirar|Por poner en borrador) \(1\)$/;
  await expect(page.getByRole('heading', { name: suFase })).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: '(puntos exactos)' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /^Cambiar la corrección de/ })).toHaveAttribute(
    'href',
    /\/correccion\/T\d{2}-A/,
  );
  await expect(page.getByText('No se encuentra la extensión de Chrome de SaerTa.')).toBeVisible();
  const desplegar = page.getByRole('button', { name: 'Desplegar todas' });
  if (await desplegar.isVisible()) await desplegar.click();
  await page.getByRole('button', { name: /^Copiar el comentario de/ }).click();
  await expect(page.getByText('Copiado.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Buen comienzo');
  await page.getByRole('button', { name: /^Copiar la nota de/ }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('9,5');
  await page.getByRole('button', { name: /^Actualizar/ }).click();
  await expect(page.getByText('Comprobado ahora con Classroom.')).toBeVisible();
  await expect(page.getByText(/^Ya enviados \(\d+\)$/)).toBeVisible();
  await sinFallos(page);
  await page.getByRole('button', { name: /^Comentario puesto/ }).click();
  await expect(page.getByText('Anotado: el comentario ya está puesto.')).toBeVisible();
  // La nota sigue sin estar en Classroom: no pasa a «Ya enviados».
  await sinFallos(page);
  await page.getByRole('button', { name: /^Deshacer «Comentario puesto»/ }).click();
  await expect(page.getByText('El comentario vuelve a estar pendiente.')).toBeVisible();
  await expect(page.getByRole('heading', { name: suFase })).toBeVisible();
  await page.goto(`${ruta}/correccion`);

  await page.getByText('Borrar las correcciones de esta tarea').click();
  await page.getByRole('button', { name: 'Borrar definitivamente' }).click();
  await expect(page.getByText('Correcciones borradas.')).toBeVisible();
  await expect(page.getByText('Validado')).toHaveCount(0);
  // El 400 de una respuesta que no vale también sale en la consola: aquí solo importa la CSP.
  expect(errores.filter((e) => e.includes('Content Security Policy'))).toEqual([]);
});

test('sin adjuntos ni descarga, la nota se pone a mano', async ({ page }) => {
  const oral = clase.work[3];
  if (!oral) throw new Error('Falta la tarea sin adjuntos');
  const rutaOral = `/clases/${clase.course.id}/tareas/${oral.work.id}`;
  await conectarComo(page, cuenta);
  await page.goto(rutaOral);
  await page.getByRole('button', { name: 'Iniciar correcciones' }).click();
  await expect(page.getByText('No hace falta')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Corregir a mano' })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(clase.students.length);
  await expect(page.getByRole('button', { name: 'Preparar el texto para la IA' })).toHaveCount(0);
  await sinFallos(page);

  // Alguien que no ha entregado: también se le puede poner nota.
  const fila = page.getByRole('row').filter({ hasText: 'Asignada' }).first();
  const nombre = ((await fila.getByRole('rowheader').textContent()) ?? '').trim();
  await fila.getByRole('link', { name: /^Poner nota/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: nombre })).toBeVisible();
  await sinFallos(page);
  for (const { title } of rubric.criteria) {
    await page.getByRole('group', { name: title }).getByRole('radio').first().check();
  }
  // La rúbrica suma 10 y la tarea vale 20.
  await expect(page.getByText('Nota según la rúbrica: 20 (la rúbrica suma 10 de 10)')).toBeVisible();
  await page.getByRole('button', { name: 'Validar y seguir' }).click();
  await expect(page.getByText(/validado\.$/)).toBeVisible();
  await page.goto(`${rutaOral}/devolucion`);
  await expect(page.getByText(nombre).first()).toBeVisible();

  // A los demás, lo mismo de una vez. No viene nadie marcado.
  await page.goto(`${rutaOral}/correccion`);
  const faltan = clase.students.length - 1;
  const juntos = page.getByRole('group', { name: 'Lo mismo para los marcados' });
  await expect(juntos).toBeHidden();
  await page.getByRole('checkbox', { name: 'Alumnado (marcar todos)' }).check();
  await page.getByRole('checkbox', { name: nombre, exact: true }).uncheck();
  const validar = juntos.getByRole('button', { name: `Validar los marcados (${faltan})` });
  await validar.click();
  await expect(juntos.getByRole('alert')).toHaveText('Escribe una nota o un comentario.');
  await juntos.getByLabel('Nota (sobre 20)').fill('0');
  await juntos.getByRole('textbox', { name: /^Comentario/ }).fill('No consta tu entrega.');
  await sinFallos(page);
  await validar.click();
  await expect(page.getByText(`Validados: ${faltan}.`)).toBeVisible();
  await expect(page.getByText('Validado · nota 0')).toHaveCount(faltan);
  await expect(juntos).toBeHidden();
  await page.getByRole('checkbox', { name: nombre, exact: true }).check();
  await expect(juntos.getByLabel('Nota (sobre 20)')).toHaveValue('');
  await expect(juntos.getByRole('button', { name: 'Validar los marcados (1)' })).toBeVisible();
});
