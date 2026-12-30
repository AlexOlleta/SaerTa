import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { clases, conectarComo, docentes } from './cuentas';

// Una tarea que no usa ningún otro test: descargan en la misma carpeta.
const cuenta = docentes[3];
const clase = clases.filter((c) => c.teacherId === cuenta?.id)[1];
const otra = clases.find((c) => c.teacherId === docentes[2]?.id);
const tarea = clase?.work[0];

test('guarda una tarea en Drive y la recupera', async ({ page }) => {
  if (!cuenta || !clase || !tarea || !otra) throw new Error('Faltan clases inventadas');
  const ruta = `/clases/${clase.course.id}/tareas/${tarea.work.id}`;
  await conectarComo(page, cuenta);
  await page.goto(`${ruta}/descarga`);
  await page.getByRole('link', { name: 'Dar permiso para leer Drive' }).click();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await page.getByRole('button', { name: 'Descargar' }).click();
  await expect(page.getByRole('status')).toContainText('Descarga terminada');

  await page.getByRole('link', { name: 'Copia en Drive' }).click();
  await page.getByRole('link', { name: 'Dar permiso para guardar en Drive' }).click();
  await expect(page.getByText('También quiere guardar archivos en su Drive')).toBeVisible();
  await page.getByRole('button', { name: 'Denegar' }).click();
  await expect(page.getByRole('alert')).toContainText('Sin permiso para guardar en Drive');
  await page.getByRole('link', { name: 'Dar permiso para guardar en Drive' }).click();
  await page.getByRole('button', { name: 'Permitir' }).click();
  await expect(page.getByText('No hay ninguna copia de esta tarea.')).toBeVisible();

  await page.getByRole('button', { name: 'Guardar en Drive' }).click();
  await expect(page.getByRole('status')).toContainText('Copia guardada');
  await expect(page.getByText('Es la última que guardó o trajo este ordenador.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Carpeta de la copia en Drive/ })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

  // Sin marcar la casilla no se sustituye lo de aquí.
  await page.getByRole('button', { name: 'Traer a este ordenador' }).click();
  await expect(page.getByLabel('Sustituir los trabajos y las correcciones')).toBeFocused();
  // El permiso de leer Drive sigue después de dar el otro.
  await page.goto(`${ruta}/descarga`);
  const filas = await page.locator('tbody tr').count();
  expect(filas).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Borrar los adjuntos' }).click();
  await expect(page.getByRole('status')).toContainText('Adjuntos borrados');
  await page.getByRole('link', { name: 'Copia en Drive' }).click();
  await expect(page.getByLabel('Sustituir la copia aunque aquí no haya adjuntos')).toBeVisible();
  await page.getByRole('button', { name: 'Traer a este ordenador' }).click();
  await expect(page.getByRole('status')).toContainText('ya está en este ordenador');
  await page.getByRole('link', { name: 'Volver a Descargar' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(filas);

  expect((await page.goto(`/clases/${otra.course.id}/tareas/${otra.work[0]?.work.id}/copia`))?.status()).toBe(404);
});
