import { criterionMax } from '../correction/grade';
import type { CourseWork, DeliveryState, Rubric, Student, Submission } from './classroom';

export type SubmissionCounts = Record<DeliveryState | 'all', number>;

export function countSubmissions(submissions: readonly { status: DeliveryState }[]): SubmissionCounts {
  const counts: SubmissionCounts = { all: submissions.length, assigned: 0, missing: 0, turnedIn: 0, returned: 0 };
  for (const { status } of submissions) counts[status]++;
  return counts;
}

/** Sin fecha de entrega, o antes de que llegue, nadie va tarde. */
export function deliveryState({ status }: Pick<Submission, 'status'>, dueAt: Date | null, now: Date): DeliveryState {
  return status === 'missing' && (!dueAt || now < dueAt) ? 'assigned' : status;
}

/** Cómo está una tarea para el docente. `waiting`: en plazo o sin fecha, aún no urge. */
export type TaskStatus = 'waiting' | 'pending' | 'done';

/** `turnedIn`: entregas sin devolver. Quien no ha entregado no deja la tarea pendiente. */
export function taskStatus(dueAt: Date | null, turnedIn: number, now: Date): TaskStatus {
  if (!dueAt || now < dueAt) return 'waiting';
  return turnedIn > 0 ? 'pending' : 'done';
}

/** Si hay algo que descargar: lo entregado con adjuntos o con texto. Lo demás se corrige a mano. */
export function hasWork({
  status,
  attachments,
  answer,
}: Pick<Submission, 'status' | 'attachments' | 'answer'>): boolean {
  return status !== 'missing' && (attachments.length > 0 || !!answer?.trim());
}

/**
 * Si hay una nota en borrador por devolver. `old`: ya se devolvió con esa nota o ha entregado después de
 * ponerla, así que no es de su último trabajo.
 */
export function draftState({
  status,
  draftGrade,
  assignedGrade,
  draftedAt,
  turnedInAt,
}: Pick<Submission, 'status' | 'draftGrade' | 'assignedGrade' | 'draftedAt' | 'turnedInAt'>): 'none' | 'ready' | 'old' {
  if (status === 'returned' || draftGrade === null) return 'none';
  const later = draftedAt !== null && turnedInAt !== null && turnedInAt > draftedAt;
  return later || assignedGrade === draftGrade ? 'old' : 'ready';
}

export interface StudentSubmission extends Submission {
  /** `null` si ya no está en la clase. */
  student: Student | null;
}

const collator = new Intl.Collator('es');

/** Cada entrega con su alumno, por apellido y nombre; al final, quienes ya no están en la clase. */
export function withStudents(submissions: readonly Submission[], students: readonly Student[]): StudentSubmission[] {
  const byId = new Map(students.map((s) => [s.id, s]));
  return submissions
    .map((s) => ({ ...s, student: byId.get(s.studentId) ?? null }))
    .sort((a, b) => {
      if (!a.student || !b.student) return Number(!a.student) - Number(!b.student);
      return (
        collator.compare(a.student.familyName, b.student.familyName) ||
        collator.compare(a.student.fullName, b.student.fullName)
      );
    });
}

/** Por fecha de entrega, la última primero; las que no tienen, al final. A igualdad, la creada más tarde. */
export function latestDueFirst(work: readonly CourseWork[]): CourseWork[] {
  const time = (date: Date | null) => date?.getTime() ?? 0;
  return [...work].sort((a, b) => time(b.dueAt) - time(a.dueAt) || time(b.createdAt) - time(a.createdAt));
}

/** Puntos máximos de la rúbrica, o `null` si sus niveles no llevan puntos. */
export function rubricMaxPoints(rubric: Rubric): number | null {
  let total = 0;
  for (const criterion of rubric.criteria) {
    const points = criterionMax(criterion);
    if (points === null) return null;
    total += points;
  }
  return rubric.criteria.length > 0 ? total : null;
}

export interface RubricResult {
  criterion: string;
  /** Nombre del nivel; `null` si se puntuó sin elegir uno. */
  level: string | null;
  points: number | null;
}

/** Puntuación de una entrega en el orden de la rúbrica; omite los criterios sin puntuar. */
export function rubricResults(rubric: Rubric, submission: Submission): RubricResult[] {
  const grades = new Map(submission.rubricGrades.map((g) => [g.criterionId, g]));
  return rubric.criteria.flatMap((criterion) => {
    const grade = grades.get(criterion.id);
    if (!grade || (grade.levelId === null && grade.points === null)) return [];
    const level = criterion.levels.find((l) => l.id === grade.levelId);
    return [{ criterion: criterion.title, level: level?.title || null, points: grade.points ?? level?.points ?? null }];
  });
}
