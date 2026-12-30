// La página de una entrega en Classroom (vista el 2026-12-25 con la clase de pruebas). Google puede cambiarla.
import type { ExtensionWork } from '@saerta/domain/extension';
import { submissionKey } from '@saerta/domain/submission-key';
import {
  announcedGrade,
  equal,
  type PageState,
  plan,
  readMax,
  readNumber,
  type Stop,
  sameStudent,
  writeNumber,
} from './plan';

export type Failure = Stop | 'page' | 'moved' | 'unsaved';
interface Fields {
  state: PageState;
  criteria: HTMLInputElement[];
  grade: HTMLInputElement;
  /** La nota que Classroom da por puesta. */
  announced: number | null;
}

export const clean = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();
// Classroom deja ocultas en la página las entregas ya vistas.
export const visible = (element: Element) => element.checkVisibility() && element.getClientRects().length > 0;
export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** El máximo es el «/10» más cercano a la casilla: un título o un nivel también puede llevar una barra. */
function field(input: HTMLInputElement, box: Element) {
  let max: number | null = null;
  for (let near = input.parentElement; near && max === null; near = near === box ? null : near.parentElement) {
    max = readMax(near.textContent ?? '');
  }
  return { value: readNumber(input.value), max };
}

type Student = Pick<ExtensionWork, 'key' | 'name'>;
/** El bloque de este alumno. `null` si la página no es la suya o no se reconoce. */
export function findPanel(work: Student): HTMLElement | null {
  if (submissionKey(location.href) !== work.key) return null;
  // Al cambiar de entrega, la dirección cambia antes que el contenido: el bloque tiene que ser el de este
  // alumno, por su código y por su nombre. En la lista de la izquierda también sale, pero sin título.
  const name = clean(work.name);
  const student = work.key.split('/').at(-1) ?? '';
  const panels = [...document.querySelectorAll<HTMLElement>('[data-submission-id]')].filter(
    (box) =>
      sameStudent(student, box.dataset['submissionId'] ?? '') &&
      visible(box) &&
      [...box.querySelectorAll('h2')].some((title) => visible(title) && clean(title.textContent) === name),
  );
  return panels.length === 1 ? (panels[0] ?? null) : null;
}

/** Las casillas de este alumno. */
export function readPage(work: Student): Fields | null {
  const panel = findPanel(work);
  if (!panel) return null;
  const name = clean(work.name);
  // Sin nota todavía, la casilla está oculta detrás de «Sin calificación»: no se exige que se vea.
  const grades = [...panel.querySelectorAll('div[aria-label]')].flatMap((box) => {
    const label = clean(box.getAttribute('aria-label'));
    if (label !== name && !label.startsWith(`${name}:`)) return [];
    return [...box.querySelectorAll<HTMLInputElement>('input[type="text"]')].map((input) => ({ box, input, label }));
  });
  const [only] = grades;
  if (!only || grades.length > 1 || only.input.disabled || only.input.readOnly) return null;
  const criteria = [...panel.querySelectorAll<HTMLElement>('[data-criterion-id]')].filter(visible).map((box) => ({
    box,
    input: box.querySelector<HTMLInputElement>('input[type="text"]'),
  }));
  const inputs = criteria.flatMap(({ input }) => (input && !input.disabled && !input.readOnly ? [input] : []));
  if (inputs.length < criteria.length) return null;
  return {
    grade: only.input,
    announced: announcedGrade(only.label, name),
    criteria: inputs,
    state: {
      grade: field(only.input, only.box),
      criteria: criteria.map(({ box }, at) => ({
        id: box.dataset['criterionId'] ?? '',
        title: clean(box.querySelector('button')?.textContent ?? ''),
        ...field(inputs[at] as HTMLInputElement, box),
      })),
    },
  };
}

/**
 * Escribe como si se tecleara. Los avisos de entrar y salir van a mano: sin el foco en la ventana, Chrome
 * no los lanza y Classroom enseña el número pero no lo guarda.
 */
function type(input: HTMLInputElement, text: string): void {
  const focus = (name: string, bubbles: boolean) => input.dispatchEvent(new FocusEvent(name, { bubbles }));
  focus('focus', false);
  focus('focusin', true);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  focus('blur', false);
  focus('focusout', true);
}

export async function until(done: () => boolean, ms: number): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) if (done()) return true;
  return done();
}

/** Rúbrica y nota, en borrador. `null` si ha ido bien. Nunca devuelve la entrega ni toca el comentario. */
export async function fill(work: ExtensionWork): Promise<Failure | null> {
  const start = readPage(work);
  if (!start) return 'page';
  const steps = plan(work, start.state);
  if (!steps.ok) return steps.reason;
  const language = document.documentElement.lang;
  const rubricMax = start.state.criteria.reduce((sum, c) => sum + (c.max ?? 0), 0);

  for (const { at, points } of steps.criteria) {
    // Se vuelve a leer antes de cada casilla: el docente puede haber cambiado de alumno.
    const page = readPage(work);
    const input = page?.criteria[at];
    if (!page || !input) return 'moved';
    if (equal(page.state.criteria[at]?.value ?? null, points)) continue;
    type(input, writeNumber(points, language));
    // Al recoger los puntos, Classroom pone la suma en la nota: es la señal de que los guarda.
    const taken = () => {
      const now = readPage(work)?.state;
      const sum = now?.criteria.reduce((total, c) => total + (c.value ?? 0), 0) ?? null;
      return now !== undefined && equal(now.criteria[at]?.value ?? null, points) && equal(now.grade.value, sum);
    };
    if (!equal(rubricMax, work.maxPoints)) await pause(1500);
    else if (!(await until(taken, 6000))) return readPage(work) ? 'unsaved' : 'moved';
  }

  // La nota, al final: cada cambio en la rúbrica la recalcula.
  const page = readPage(work);
  if (!page) return 'moved';
  if (!equal(page.state.grade.value, steps.grade)) type(page.grade, writeNumber(steps.grade, language));
  // La casilla enseña lo escrito aunque Classroom no lo recoja; la etiqueta, solo si lo ha recogido.
  await until(() => equal(readPage(work)?.announced ?? null, steps.grade), 6000);
  // Margen para que Classroom lo envíe antes de pasar al siguiente.
  await pause(1500);
  const end = readPage(work);
  if (!end) return 'moved';
  const result = plan(work, end.state);
  return result.ok && result.same && equal(end.announced, steps.grade) ? null : 'unsaved';
}
