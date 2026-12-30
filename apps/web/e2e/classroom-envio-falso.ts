import type { BrowserContext } from '@playwright/test';

export interface Alumno {
  id: string;
  nombre: string;
  /** La nota en borrador que enseña la página. */
  nota: number | null;
  /** Classroom no llega a confirmar su comentario. */
  mudo?: boolean;
  /** Ha entregado. */
  entregado?: boolean;
  /** En su página ya hay otro alumno marcado en la lista. */
  otroMarcado?: boolean;
}
/** Lo que se ha pulsado, en orden. */
export type Envio = { alumno: string; que: 'comentario' | 'devolver'; texto?: string };

/**
 * Imita lo que la extensión usa para publicar y devolver (docs/specs/fase-4c.md): la lista con casillas, los
 * comentarios, la ventana de confirmación y las filas que cambian de sitio. Nada sale a internet.
 */
export async function classroomEnvioFalso(contexto: BrowserContext, alumnos: Alumno[], max: number): Promise<Envio[]> {
  const envios: Envio[] = [];
  await contexto.route('https://classroom.google.com/**', async (ruta) => {
    const id = new URL(ruta.request().url()).pathname.split('/').pop() ?? '';
    if (ruta.request().method() === 'POST') {
      envios.push(ruta.request().postDataJSON() as Envio);
      return ruta.fulfill({ status: 204 });
    }
    const este = alumnos.find((a) => a.id === id);
    if (!este) return ruta.fulfill({ status: 404 });
    const de = (a: Alumno) => (a.nota === null ? a.nombre : `${a.nombre}: ${a.nota} de ${max}`);
    const devuelto = (a: Alumno) => envios.some((e) => e.alumno === a.id && e.que === 'devolver');
    const filas = [...alumnos].sort((a, b) => Number(devuelto(a)) - Number(devuelto(b)));
    const publicados = envios.filter((e) => e.alumno === id && e.que === 'comentario' && !este.mudo);
    return ruta.fulfill({
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': "require-trusted-types-for 'script'" },
      body: `<!doctype html><html lang="es"><title>Classroom inventado</title>
        <button jsname="cCpBIf" disabled aria-label="Devolver trabajo a 0 alumnos seleccionados">Enviar</button>
        <table>${filas.map((a) => `<tr data-submission-id="${a.id}"><td><input type="checkbox"${este.otroMarcado && a.id !== id ? ' checked' : ''} data-nombre="${a.nombre}" data-nota="${a.nota ?? ''}"></td><td>${a.nombre}</td><td>${devuelto(a) || a.nota === null ? '' : '<span>Borrador</span>'}</td></tr>`).join('')}</table>
        <main data-submission-id="${id}"><h2>${este.nombre}</h2><p>${este.entregado ? 'Entregado' : 'Asignado'}</p>
          <div aria-label="${de(este)}"><input type="text" value="${este.nota ?? ''}"><span>/${max}</span></div>
          <div id="comentarios"><div><h2>${publicados.length} comentarios privados</h2>
            <div id="lista">${publicados.map((p) => `<div><span>${p.texto}</span></div>`).join('')}</div></div>
            <div role="textbox" contenteditable="true" style="min-height:1em"></div>
            <button aria-label="Publicar" disabled>➤</button></div>
        </main>
        <div role="dialog" hidden><h2>¿Devolver trabajo a 1 alumno?</h2><div><span id="quien"></span><div><span id="cuanto"></span><span id="corta"></span></div></div>
          <button data-mdc-dialog-action="cancel">Cancelar</button><button data-mdc-dialog-action="ok">Enviar</button></div>
        <script>
          const uno = (s) => document.querySelector(s);
          const casillas = [...document.querySelectorAll('tr input')];
          const devolver = uno('[jsname=cCpBIf]'), ventana = uno('[role=dialog]');
          const caja = uno('[role=textbox]'), publicar = uno('[aria-label=Publicar]');
          const enviar = (que, texto) => fetch(location.pathname, { method: 'POST', body: JSON.stringify({ alumno: que === 'devolver' ? casillas.find((c) => c.checked).closest('tr').dataset.submissionId : '${id}', que, texto }) });
          const contar = () => {
            const n = casillas.filter((c) => c.checked).length;
            devolver.disabled = n === 0;
            devolver.setAttribute('aria-label', 'Devolver trabajo a ' + n + (n === 1 ? ' alumno' : ' alumnos seleccionados'));
          };
          for (const c of casillas) c.addEventListener('change', contar);
          let dentro = false;
          caja.addEventListener('focus', () => { dentro = true; });
          caja.addEventListener('input', () => { publicar.disabled = !dentro || !caja.textContent; });
          publicar.onclick = async () => {
            const texto = caja.innerText;
            await enviar('comentario', texto);
            if (${este.mudo ?? false}) return;
            const nuevo = document.createElement('div');
            nuevo.textContent = texto;
            uno('#lista').append(nuevo);
            uno('#comentarios h2').textContent = '1 comentario privado';
            caja.replaceChildren();
            publicar.disabled = true;
          };
          devolver.onclick = () => setTimeout(() => {
            const c = casillas.find((x) => x.checked);
            uno('#quien').textContent = c.dataset.nombre;
            uno('#cuanto').textContent = c.dataset.nota + ' puntos de ${max}';
            uno('#corta').textContent = c.dataset.nota;
            ventana.hidden = false;
          }, 200);
          uno('[data-mdc-dialog-action=cancel]').onclick = () => { ventana.hidden = true; };
          uno('[data-mdc-dialog-action=ok]').onclick = async () => {
            await enviar('devolver');
            for (const c of casillas) { if (c.checked) c.closest('table').tBodies[0].append(c.closest('tr')); c.checked = false; }
            contar();
            ventana.hidden = true;
          };
        </script></html>`,
    });
  });
  return envios;
}
