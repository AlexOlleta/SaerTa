// Notas puestas en Classroom, sin validar en la app (ADR 0013). Las ha escrito el docente allí: aquí se
// enseñan y, si están en borrador, se pueden devolver. No se guardan ni cuentan como validadas.
import { createHash } from 'node:crypto';
import {
  criterionMax,
  draftState,
  type Phase,
  type RubricCriterion,
  type Sendable,
  type Submission,
  shipping,
  withStudents,
} from '@saerta/domain';
import type { LoadedCorrections } from './load';

const PREFIX = 'classroom-';
export const isDraftVersion = (version: string) => version.startsWith(PREFIX);

/** Cambia con la nota, la rúbrica o una entrega nueva. Resumido: a la hora programada se da sin sesión. */
function draftVersion({ id, status, draftGrade, rubricGrades, turnedInAt }: Submission): string {
  const seen = JSON.stringify([id, status, draftGrade, rubricGrades, turnedInAt]);
  return PREFIX + createHash('sha256').update(seen).digest('hex');
}

function scored(criteria: RubricCriterion[], { rubricGrades }: Submission) {
  const there = new Map(rubricGrades.map((g) => [g.criterionId, g]));
  return criteria.flatMap((criterion) => {
    const { id, title, levels } = criterion;
    const level = levels.find((l) => l.id === there.get(id)?.levelId);
    const points = there.get(id)?.points ?? level?.points ?? null;
    if (points === null) return [];
    return [{ id, title, level: level?.title || null, points, max: criterionMax(criterion) }];
  });
}

/** Nunca `draft`: ya está puesta en Classroom. Se ha devuelto, se puede devolver o hay que mirarla. */
function draftPhase({ grade, resubmitted }: Sendable): Phase {
  if (grade === 'returned') return 'done';
  return grade === 'ready' && !resubmitted ? 'ready' : 'check';
}

export function draftWorks({ rubric, submissions, students, codes, of }: LoadedCorrections) {
  const criteria = rubric.status === 'ok' ? rubric.rubric.criteria : [];
  return withStudents(submissions, students).flatMap((submission) => {
    const state = draftState(submission);
    const code = codes.get(submission.id);
    // Lo validado aquí sigue su camino: manda la nota validada.
    const sent = submission.status === 'returned' && submission.assignedGrade !== null;
    if ((state === 'none' && !sent) || !code || of({ submissionId: submission.id }).validation) return [];
    const sendable: Sendable = {
      comment: 'none',
      grade: sent ? 'returned' : rubric.status === 'unavailable' ? 'unplaced' : 'ready',
      resubmitted: state === 'old',
    };
    const there = scored(criteria, submission);
    return [
      {
        code,
        submissionId: submission.id,
        turnedIn: submission.status !== 'missing',
        name: submission.student?.fullName ?? null,
        link: submission.link,
        version: draftVersion(submission),
        grade: sent ? submission.assignedGrade : submission.draftGrade,
        criteria: there,
        comment: '',
        resubmitted: sendable.resubmitted,
        status: state === 'old' ? ('check' as const) : ('same' as const),
        sendable,
        phase: draftPhase(sendable),
        ships: {
          both: shipping(sendable, 'both'),
          comment: shipping(sendable, 'comment'),
          grade: shipping(sendable, 'grade'),
        },
      },
    ];
  });
}
