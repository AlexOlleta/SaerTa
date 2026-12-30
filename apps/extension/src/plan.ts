// Decide qué se escribe en la página de una entrega. Ante cualquier duda, nada.
import type { ExtensionWork } from '@saerta/domain/extension';

/** Una casilla de la página, con lo que hay escrito y el máximo que muestra. */
export interface Field {
  value: number | null;
  max: number | null;
}
export interface PageState {
  criteria: (Field & { id: string; title: string })[];
  grade: Field;
}

export type Stop = 'criteria' | 'max';
export type Plan =
  | {
      ok: true;
      /** Posición de la casilla en la página y puntos. */
      criteria: { at: number; points: number }[];
      grade: number;
      /** Ya hay algo puesto que se perdería. */
      replaces: boolean;
      /** La página ya está como se validó. */
      same: boolean;
    }
  | { ok: false; reason: Stop };

export const equal = (a: number | null, b: number | null) =>
  a === b || (a !== null && b !== null && Math.abs(a - b) < 0.005);

/** Lo escrito en una casilla, con coma o con punto. `null`: vacía o no es un número. */
export function readNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}

/** El máximo de una casilla: «/10». */
export const readMax = (text: string) => readNumber(/\/\s*(\d+(?:[.,]\d+)?)/.exec(text)?.[1] ?? '');

/** Con coma o con punto, según el idioma de la página. */
export const writeNumber = (value: number, language: string) =>
  new Intl.NumberFormat(language || 'es', { maximumFractionDigits: 2, useGrouping: false }).format(value);

function decode(id: string): string {
  try {
    return atob(id);
  } catch {
    return id;
  }
}

/** Si el alumno de la dirección («29244914090Z» en base64) es el del bloque de la página («29244914090»). */
export const sameStudent = (reference: string, id: string) =>
  id !== '' && (reference === id || decode(reference).replace(/\D$/, '') === id);

/** La nota que Classroom ha recogido, en la etiqueta de su bloque: «Nombre: 7,5 de 10». Sin nota, «Nombre». */
export function announcedGrade(label: string, name: string): number | null {
  if (!label.startsWith(`${name}:`)) return null;
  return readNumber(/\d+(?:[.,]\d+)?/.exec(label.slice(name.length))?.[0] ?? '');
}

/** Por su código, que la página lleva en base64; si no, por su título, si solo hay uno así. */
function locate(criteria: PageState['criteria'], { id, title }: { id: string; title: string }): number {
  const byId = criteria.findIndex((c) => c.id === id || decode(c.id) === id);
  if (byId >= 0) return byId;
  const alike = criteria.flatMap((c, at) => (c.title.trim() === title.trim() ? [at] : []));
  return alike.length === 1 ? (alike[0] ?? -1) : -1;
}

export function plan(work: Pick<ExtensionWork, 'criteria' | 'grade' | 'maxPoints'>, page: PageState): Plan {
  const criteria: { at: number; points: number }[] = [];
  let replaces = page.grade.value !== null && !equal(page.grade.value, work.grade);
  let same = equal(page.grade.value, work.grade);
  if (!equal(page.grade.max, work.maxPoints)) return { ok: false, reason: 'max' };
  for (const criterion of work.criteria) {
    const at = locate(page.criteria, criterion);
    const field = page.criteria[at];
    if (!field || criteria.some((c) => c.at === at)) return { ok: false, reason: 'criteria' };
    if (!equal(field.max, criterion.max)) return { ok: false, reason: 'max' };
    criteria.push({ at, points: criterion.points });
    if (equal(field.value, criterion.points)) continue;
    same = false;
    if (field.value !== null) replaces = true;
  }
  return { ok: true, criteria, grade: work.grade, replaces, same };
}
