import type { Rubric, RubricCriterion } from '../classroom/classroom';

const POINTS = /^\d{1,4}(?:[.,]\d{1,2})?$/;

/** Lo escrito en una casilla de puntos: `null` si está vacía; `undefined` si no es un número entre 0 y `max`. */
export function readPoints(typed: string, max: number | null): number | null | undefined {
  const text = typed.trim();
  if (text === '') return null;
  if (max === null || !POINTS.test(text)) return undefined;
  const value = Number(text.replace(',', '.'));
  // Un 75 por un 7,5 es fácil de escribir y difícil de ver después.
  return value <= max ? value : undefined;
}

/** Los puntos del nivel más alto; `null` si ningún nivel lleva puntos. */
export function criterionMax({ levels }: RubricCriterion): number | null {
  const points = levels.flatMap((l) => (l.points === null ? [] : [l.points]));
  return points.length > 0 ? Math.max(...points) : null;
}

/**
 * Suma de los puntos de cada criterio: los exactos que escriba el docente o, si no, los del nivel elegido.
 * `null` si falta algún criterio o si algún nivel no lleva puntos: una suma a medias parecería una nota baja.
 */
export function rubricGrade(
  rubric: Rubric,
  chosen: Readonly<Record<string, string | null | undefined>>,
  exact: Readonly<Record<string, number | null | undefined>> = {},
): number | null {
  if (rubric.criteria.length === 0) return null;
  let total = 0;
  for (const { id, levels } of rubric.criteria) {
    const points = exact[id] ?? levels.find((l) => l.id === chosen[id])?.points ?? null;
    if (points === null) return null;
    total += points;
  }
  return Math.round(total * 100) / 100;
}

/**
 * La suma de la rúbrica en los puntos de la tarea: 12 de 15 son 8 de 10. Con dos decimales, como Classroom.
 * `null` si la rúbrica no tiene puntos que repartir.
 */
export function convertGrade(sum: number, rubricPoints: number, maxPoints: number): number | null {
  if (rubricPoints <= 0) return null;
  // El pequeño añadido evita que un 1,005 mal representado baje a 1.
  return Math.round((sum * maxPoints * 100) / rubricPoints + 1e-6) / 100;
}
