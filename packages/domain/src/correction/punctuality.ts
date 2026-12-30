import type { CourseWork, Submission } from '../classroom/classroom';

export type Punctuality =
  | { status: 'noDueDate' }
  | { status: 'onTime' }
  | { status: 'missing' }
  /** Sin entregar, pero todavía a tiempo. */
  | { status: 'assigned' }
  /** `delay`: "2 días y 3 h"; `null` si no se sabe cuánto. */
  | { status: 'late'; delay: string | null };

const MINUTE = 60_000;

/** Las dos unidades mayores bastan: "2 días y 3 h", "11 h y 40 min". */
export function delayText(milliseconds: number): string {
  const minutes = Math.max(1, Math.floor(milliseconds / MINUTE));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const parts =
    days > 0
      ? [days === 1 ? '1 día' : `${days} días`, hours % 24 > 0 && `${hours % 24} h`]
      : [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} min`];
  return parts.filter(Boolean).join(' y ');
}

/** Si hubo retraso lo dice Classroom, que conoce las prórrogas; la hora solo sirve para saber cuánto. */
export function punctuality(
  { dueAt }: Pick<CourseWork, 'dueAt'>,
  { late, turnedInAt }: Pick<Submission, 'late' | 'turnedInAt'>,
): Exclude<Punctuality, { status: 'missing' | 'assigned' }> {
  if (late) {
    const delay = dueAt && turnedInAt ? turnedInAt.getTime() - dueAt.getTime() : 0;
    return { status: 'late', delay: delay > 0 ? delayText(delay) : null };
  }
  return dueAt ? { status: 'onTime' } : { status: 'noDueDate' };
}
