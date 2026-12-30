import { expect, test } from '@playwright/test';
import { clases, conectarComo, docentes } from './cuentas';

const [, , ajena, cuenta] = docentes;
const clase = clases.find((c) => c.teacherId === cuenta?.id);
const tarea = clase?.work[0];
if (!ajena || !clase || !tarea) throw new Error('Faltan clases inventadas');
const ruta = `/clases/${clase.course.id}/tareas/${tarea.work.id}`;

test('no puedo corregir lo de otro', async ({ page, baseURL }) => {
  await conectarComo(page, ajena);
  for (const [otra, acciones] of [
    [ruta, ['corregir']],
    [`${ruta}/correccion`, ['preparar', 'leer', 'juntos', 'borrar']],
    [`${ruta}/correccion/T01-A01`, ['validar', 'reabrir']],
    [`${ruta}/devolucion`, ['marcar', 'desmarcar', 'enviar', 'anotar', 'aclarar', 'programar', 'activar', 'cancelar']],
  ] as const) {
    expect((await page.goto(otra))?.status()).toBe(404);
    for (const accion of acciones) {
      const respuesta = await page.request.post(`${otra}?/${accion}`, { form: {}, headers: { origin: baseURL ?? '' } });
      expect(respuesta.status()).toBe(404);
    }
  }
});
