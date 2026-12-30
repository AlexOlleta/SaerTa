import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { clases, conectarComo, docente } from './cuentas';

test('lo adjunto sin entregar se abre desde «Corregir a mano»', async ({ page }) => {
  await conectarComo(page, docente);
  const suya = clases.filter((c) => c.teacherId === docente.id)[1];
  const falta = suya?.work[0]?.submissions.find((s) => s.status === 'missing');
  const alguien = suya?.students.find((s) => s.id === falta?.studentId);
  const nombre = alguien?.fullName ?? '';
  const rutaSuya = `/clases/${suya?.course.id}/tareas/${suya?.work[0]?.work.id}`;
  await page.goto(rutaSuya);
  await page.getByRole('button', { name: 'Iniciar correcciones' }).click();
  await expect(page).toHaveURL(`${rutaSuya}/descarga`);
  await page.goto(`${rutaSuya}/correccion`);
  const fila = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nombre, exact: true }) });
  await expect(fila.locator('.state-missing')).toHaveText('Sin entregar');
  await expect(fila.getByRole('checkbox', { name: nombre, exact: true })).not.toBeChecked();
  await expect(fila.getByRole('link', { name: /Plantilla del comentario/ })).toHaveAttribute('href', /^https:/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await fila.getByRole('link', { name: /^Poner nota/ }).click();
  await expect(page.getByText('no lo ha entregado: puede seguir cambiándolo')).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(`^${nombre} - Plantilla`) })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // El nombre, donde está el cursor; sin haber entrado en el texto, al principio.
  const pila = nombre.slice(0, nombre.length - (alguien?.familyName.length ?? 0)).trim();
  const comentario = page.getByRole('textbox', { name: /^Comentario/ });
  const boton = page.getByRole('button', { name: /^Nombre/ });
  await boton.click();
  await expect(comentario).toHaveValue(pila);
  await expect(comentario).toBeFocused();
  await page.keyboard.type(', entrega cuando puedas. Ánimo, .');
  await page.keyboard.press('ArrowLeft');
  await boton.click();
  await expect(comentario).toHaveValue(`${pila}, entrega cuando puedas. Ánimo, ${pila}.`);
  // Un código, como los que escribe la IA en vez del nombre, se cambia de una vez.
  const codigo = page.url().split('/').at(-1) ?? '';
  await comentario.fill(`[${codigo}], entrega cuando puedas.`);
  await page.getByRole('button', { name: `Cambiar ${codigo} por el nombre` }).click();
  await expect(comentario).toHaveValue(`${pila}, entrega cuando puedas.`);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Validar y seguir' }).click();
  await expect(page.getByText(`${codigo} validado.`)).toBeVisible();

  // A varios: la marca, que es el nombre de cada uno.
  await page.goto(`${rutaSuya}/correccion`);
  await fila.getByRole('checkbox', { name: nombre, exact: true }).check();
  await boton.click();
  await expect(comentario).toHaveValue('[nombre]');
  await page.keyboard.type(', sigo esperando.');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Validar los marcados (1)' }).click();
  await expect(page.getByText('Validados: 1.')).toBeVisible();
  await page.goto(`${rutaSuya}/devolucion`);
  await page.getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
  await expect(page.getByText(`${pila}, sigo esperando.`)).toBeVisible();
});
