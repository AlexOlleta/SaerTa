// Publicar y devolver en la página de Classroom (vista el 2026-12-26 con la clase de pruebas).
import type { Shipment } from '@saerta/domain/sending';
import type { Outcome } from './batch';
import { clean, findPanel, pause, readPage, until, visible } from './page';
import { equal, plan, readNumber, sameStudent } from './plan';

/** Permisos y avisos al segundo plano, justo antes y después de cada pulsación sin vuelta atrás. */
export interface Guard {
  mayPublish: () => Promise<boolean>;
  published: () => Promise<unknown>;
  mayReturn: () => Promise<boolean>;
}
const WAIT = 15_000;
const bare = (text: string | null) => (text ?? '').replace(/\s+/g, '');
const all = <T extends HTMLElement>(selector: string, root: ParentNode = document) =>
  [...root.querySelectorAll<T>(selector)].filter(visible);

/** El recuadro del comentario privado, su título («1 comentario privado») y su botón. */
function commentArea(work: Shipment) {
  const panel = findPanel(work);
  const boxes = panel ? all('[role="textbox"][contenteditable="true"]', panel) : [];
  const [box] = boxes;
  if (!panel || !box || boxes.length > 1) return null;
  let area: HTMLElement = box;
  while (area !== panel && !area.querySelector('h2')) area = area.parentElement ?? panel;
  const buttons = all<HTMLButtonElement>('button[aria-label]', area).filter((b) =>
    /^(Publicar|Post)$/i.test(clean(b.getAttribute('aria-label'))),
  );
  const [button] = buttons;
  const title = area.querySelector('h2');
  if (area === panel || !title || !button || buttons.length > 1) return null;
  const text = bare(work.comment);
  const there = [...area.querySelectorAll('*')].some(
    (e) => !e.contains(box) && !box.contains(e) && bare(e.textContent) === text,
  );
  return { box, button, title: clean(title.textContent), there };
}

function write(box: HTMLElement, text: string): void {
  const focus = (name: string, bubbles: boolean) => box.dispatchEvent(new FocusEvent(name, { bubbles }));
  focus('focus', false);
  focus('focusin', true);
  const lines = text.split('\n').flatMap((line, at) => (at === 0 ? [line] : [document.createElement('br'), line]));
  box.replaceChildren(...(text ? lines : []));
  box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
}

/** `null`: ha salido, o ya estaba. */
async function publish(work: Shipment, guard: Guard): Promise<Outcome | null> {
  const text = work.comment ?? '';
  const before = commentArea(work);
  if (!before) return 'page';
  if (before.there) {
    await guard.published();
    return null;
  }
  // Hay algo escrito sin publicar: es del docente.
  if (bare(before.box.textContent)) return 'draft';
  write(before.box, text);
  const ready = () => {
    const now = commentArea(work);
    return now && !now.button.disabled && !now.there && bare(now.box.textContent) === bare(text) ? now : null;
  };
  await until(() => ready() !== null, 5000);
  if (!ready() || !(await guard.mayPublish())) {
    const now = commentArea(work);
    if (now) write(now.box, '');
    return now ? 'stopped' : 'moved';
  }
  // A partir de aquí consta como empezado: si no se llega a pulsar, queda como duda.
  const now = ready();
  if (!now) return 'comment-doubt';
  now.button.click();
  const out = () => {
    const after = commentArea(work);
    return !!after && !bare(after.box.textContent) && (after.there || after.title !== now.title);
  };
  if (!(await until(out, WAIT))) return 'comment-doubt';
  await guard.published();
  return null;
}

const rows = () => all('tr[data-submission-id]');
const checkbox = (row: Element) => row.querySelector<HTMLInputElement>('input[type="checkbox"]');
const selected = () => rows().filter((row) => checkbox(row)?.checked);
const isRow = (work: Shipment, row: HTMLElement) =>
  sameStudent(work.key.split('/').at(-1) ?? '', row.dataset['submissionId'] ?? '');
/** «Devolver trabajo a 1 alumno». */
function returnButton(): HTMLButtonElement | null {
  const found = all<HTMLButtonElement>('button[jsname="cCpBIf"]');
  return found.length === 1 ? (found[0] ?? null) : null;
}

/** La ventana de confirmación, solo si habla de este alumno y de su nota, y de nadie más. */
function confirmation(work: Shipment): HTMLButtonElement | null {
  const dialogs = all('[role="dialog"]');
  const [dialog] = dialogs;
  if (!dialog || dialogs.length > 1 || !work.grade) return null;
  const texts = [...dialog.querySelectorAll('*')].map((e) => clean(e.textContent));
  const { grade, maxPoints } = work.grade;
  // «7 puntos de 10» o «7/10».
  const grades = texts.flatMap((t) => {
    const [, value = '', max = ''] = /^(\d+(?:[.,]\d+)?)\D+(\d+(?:[.,]\d+)?)$/.exec(t) ?? [];
    return value ? [equal(readNumber(value), grade) && equal(readNumber(max), maxPoints)] : [];
  });
  const accept = all<HTMLButtonElement>('button[data-mdc-dialog-action="ok"]', dialog);
  const right = texts.includes(clean(work.name)) && grades.some(Boolean);
  return right && accept.length === 1 && !accept[0]?.disabled ? (accept[0] ?? null) : null;
}

/** En la lista, la nota sin devolver lleva «Borrador». */
const isDraft = (row: HTMLElement) =>
  [...row.querySelectorAll('*')].some((e) => /^(Borrador|Draft)\b/i.test(clean(e.textContent)));
/** No había entregado al repasarlo y ahora sí: «Entregado», bajo el nombre. */
function turnedInSince(work: Shipment): boolean {
  const panel = findPanel(work);
  if (work.turnedIn || !panel) return false;
  const box = panel.querySelector('[role="textbox"]')?.closest('[data-type]');
  return [...panel.querySelectorAll('*')].some(
    (e) => !box?.contains(e) && /^(Entregado|Turned in)\b/i.test(clean(e.textContent)),
  );
}

/** La nota y la rúbrica de Classroom son las validadas. */
function asValidated(work: Shipment): boolean {
  const page = work.grade && readPage(work);
  if (!work.grade || !page) return false;
  const steps = plan({ ...work, ...work.grade }, page.state);
  return steps.ok && steps.same && equal(page.announced, work.grade.grade);
}

async function giveBack(work: Shipment, guard: Guard): Promise<Outcome | null> {
  const row = rows().find((r) => isRow(work, r));
  const box = row && checkbox(row);
  if (!box) return 'row';
  if (selected().length > 0) return 'selected';
  box.click();
  const alone = () => {
    const now = selected();
    const button = returnButton();
    const [one] = now;
    const mine = now.length === 1 && !!one && isRow(work, one);
    return mine && button && !button.disabled && /\b1\b/.test(button.getAttribute('aria-label') ?? '') ? button : null;
  };
  /** Deja la página como estaba. */
  const undo = async (outcome: Outcome): Promise<Outcome> => {
    for (const cancel of all('[role="dialog"] button[data-mdc-dialog-action="cancel"]')) cancel.click();
    await until(() => all('[role="dialog"]').length === 0, 3000);
    for (const one of selected()) if (isRow(work, one)) checkbox(one)?.click();
    return outcome;
  };
  await until(() => alone() !== null, 5000);
  const button = alone();
  if (!button) return undo('selected');
  button.click();
  await until(() => confirmation(work) !== null, 5000);
  if (!confirmation(work) || !alone() || !asValidated(work)) return undo('dialog');
  if (!(await guard.mayReturn())) return undo('stopped');
  const accept = alone() && asValidated(work) ? confirmation(work) : null;
  if (!accept) return undo('dialog');
  accept.click();
  // Al terminar, Classroom cierra la ventana y desmarca al alumno.
  const done = () =>
    all('[role="dialog"]').length === 0 && selected().length === 0 && returnButton()?.disabled === true;
  return (await until(done, WAIT)) ? null : 'return-doubt';
}

export async function deliver(work: Shipment, guard: Guard): Promise<Outcome> {
  const reads = () =>
    findPanel(work) !== null &&
    (work.comment === null || commentArea(work) !== null) &&
    (work.grade === null || (asValidated(work) && rows().some((r) => isRow(work, r))));
  await until(reads, WAIT);
  // Margen para los comentarios que ya hubiera: llegan después que el alumno.
  await pause(1500);
  if (!findPanel(work)) return 'page';
  if (turnedInSince(work)) return 'resubmitted';
  if (work.grade) {
    if (!asValidated(work)) return readPage(work) ? 'changed' : 'page';
    // Antes de publicar, que se vaya a poder devolver: mejor nada que la mitad.
    if (!returnButton()) return 'page';
    const row = rows().find((r) => isRow(work, r));
    if (!row) return 'row';
    if (!isDraft(row)) return 'returned';
    if (selected().length > 0) return 'selected';
  }
  const failed = work.comment === null ? null : await publish(work, guard);
  if (failed) return failed;
  if (!work.grade) return 'sent';
  if (!findPanel(work)) return 'moved';
  return (await giveBack(work, guard)) ?? 'sent';
}
