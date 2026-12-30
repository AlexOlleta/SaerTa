// Códigos de tareas y entregas (ADR 0004): al azar y sin repetir.

const pad = (n: number) => String(n).padStart(2, '0');

export const taskCode = (task: number) => `T${pad(task)}`;
export const submissionCode = (task: number, code: number) => `${taskCode(task)}-A${pad(code)}`;

/** `count` números libres al azar. `randomInt(max)` da un entero en [0, max). */
export function pickCodes(used: Iterable<number>, count: number, randomInt: (max: number) => number): number[] {
  const taken = new Set(used);
  let limit = 99;
  while (limit < taken.size + count) limit = limit * 10 + 9;
  const free: number[] = [];
  for (let n = 1; n <= limit; n++) if (!taken.has(n)) free.push(n);
  return Array.from({ length: count }, () => free.splice(randomInt(free.length), 1)[0] as number);
}

/** Cambia el número de tarea en los códigos de un texto o de un nombre de fichero. */
export const recode = (text: string, from: number, to: number): string =>
  text.replace(new RegExp(`\\b${taskCode(from)}-A(?=\\d{2})`, 'g'), `${taskCode(to)}-A`);
