import type { Submission } from '../classroom/classroom';
import type { Validation } from './correction';

/** `none`: lo validado no lleva nada que comparar. */
export type Match = 'same' | 'different' | 'missing' | 'none';

const compare = <T>(ours: T | null, theirs: T | null): Match => {
  if (ours === null) return 'none';
  if (theirs === null) return 'missing';
  return ours === theirs ? 'same' : 'different';
};

export interface Comparison {
  grade: Match;
  /** Por identificador de criterio. */
  criteria: Map<string, Match>;
}

/** Lo validado frente a lo que hay ahora en Classroom, en borrador o devuelto (docs/specs/fase-4.md). */
export function compareWithClassroom(
  { grade, levels }: Pick<Validation, 'grade' | 'levels'>,
  { draftGrade, assignedGrade, rubricGrades }: Pick<Submission, 'draftGrade' | 'assignedGrade' | 'rubricGrades'>,
): Comparison {
  const there = new Map(rubricGrades.map((g) => [g.criterionId, g]));
  const criteria = levels.map(({ criterionId, levelId, points }): [string, Match] => {
    const theirs = there.get(criterionId);
    // Al escribir los puntos, el nivel lo elige Classroom: solo cuenta si no hay puntos.
    const match = points === null ? compare(levelId, theirs?.levelId ?? null) : compare(points, theirs?.points ?? null);
    return [criterionId, match];
  });
  return { grade: compare(grade, draftGrade ?? assignedGrade), criteria: new Map(criteria) };
}

/** `none`: todavía nada puesto. `check`: algo es distinto, está a medias o hay que mirarlo. */
export type Placement = 'none' | 'check' | 'same';

/** Todo lo de un trabajo, resumido en una sola cosa. `alert`: hay otro motivo para mirarlo. */
export function placement(matches: readonly Match[], alert: boolean): Placement {
  const compared = matches.filter((m) => m !== 'none');
  if (alert) return 'check';
  if (compared.every((m) => m === 'missing')) return 'none';
  return compared.every((m) => m === 'same') ? 'same' : 'check';
}
