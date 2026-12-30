import type { BrowserContext } from '@playwright/test';
import type { Rubric } from '@saerta/domain';

/** Lo guardado de una entrega: las casillas de la rúbrica, por código, y la nota. */
export type Guardado = Record<string, string>;

/**
 * Imita la página de una entrega de Classroom (docs/specs/fase-4.md): los códigos en base64, la nota que se
 * recalcula con la rúbrica y lo escrito, que solo se guarda al salir de la casilla. Nada sale a internet.
 */
export async function classroomFalso(
  contexto: BrowserContext,
  { nombres, rubrica }: { nombres: Map<string, string>; rubrica: Rubric },
): Promise<Map<string, Guardado>> {
  const guardado = new Map<string, Guardado>();
  await contexto.route('https://classroom.google.com/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    const alumno = url.pathname.split('/').pop() ?? '';
    if (ruta.request().method() === 'POST') {
      guardado.set(alumno, ruta.request().postDataJSON() as Guardado);
      return ruta.fulfill({ status: 204 });
    }
    const nombre = nombres.get(alumno);
    if (!nombre) return ruta.fulfill({ status: 404 });
    const valores = guardado.get(alumno) ?? {};
    const casilla = (id: string, max: number) =>
      `<span><input type="text" data-id="${id}" value="${valores[id] ?? ''}" aria-label="${id}"><span>/${max}</span></span>`;
    const criterios = rubrica.criteria.map(({ id, title, levels }) => {
      const max = Math.max(...levels.map((l) => l.points ?? 0));
      return `<div data-criterion-id="${Buffer.from(id).toString('base64')}"><button>${title}</button>${casilla(id, max)}</div>`;
    });
    return ruta.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': "require-trusted-types-for 'script'; style-src 'self'" },
      body: `<!doctype html><html lang="es"><title>Classroom inventado</title>
        <div hidden><div data-submission-id="${alumno}"><h2>${nombre}</h2>
          <div aria-label="${nombre}">${casilla('nota', 10)}</div></div></div>
        <table><tr data-submission-id="${alumno}"><td>${nombre}</td></tr></table>
        <main data-submission-id="${alumno}"><h2>${nombre}</h2>
        <p>Sin calificación</p><div class="oculta"><div aria-label="${nombre}">${casilla('nota', 10)}</div></div>
        <div id="rubrica">${criterios.join('')}</div>
        <button id="devolver">Devolver</button></main>
        <script>
          const ver = [...document.querySelectorAll('main input')];
          // Como allí: la rúbrica llega algo después que el nombre y la nota.
          const rubrica = document.querySelector('#rubrica');
          rubrica.remove();
          setTimeout(() => document.querySelector('#devolver').before(rubrica), 800);
          const bloque = document.querySelector('main [aria-label]');
          const nombre = bloque.getAttribute('aria-label');
          // Como allí: sin nota, la casilla está oculta detrás de «Sin calificación».
          const etiquetar = () => {
            document.querySelector('.oculta').hidden = !nota.value;
            document.querySelector('main p').hidden = !!nota.value;
            bloque.setAttribute('aria-label', nota.value ? nombre + ': ' + nota.value + ' de 10' : nombre);
          };
          const nota = ver.find((i) => i.dataset.id === 'nota');
          etiquetar();
          const numero = (i) => Number(i.value.replace(',', '.')) || 0;
          document.querySelector('#devolver').onclick = () => { document.title = 'DEVUELTO'; };
          for (const i of ver) i.addEventListener('blur', () => {
            if (i !== nota) {
              const suma = ver.filter((x) => x !== nota).reduce((s, x) => s + numero(x), 0);
              nota.value = String(suma).replace('.', ',');
            }
            etiquetar();
            fetch(location.pathname, { method: 'POST', body: JSON.stringify(Object.fromEntries(ver.map((x) => [x.dataset.id, x.value]))) });
          });
        </script></html>`,
    });
  });
  return guardado;
}
