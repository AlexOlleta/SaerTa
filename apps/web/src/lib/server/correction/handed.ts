// Lo validado de una tarea y si ya está en Classroom (docs/specs/fase-4.md).
import {
  type Correction,
  commentState,
  compareWithClassroom,
  criterionMax,
  gradeState,
  type Match,
  type Placement,
  phaseOf,
  placement,
  type Sendable,
  shipping,
  showName,
  withStudents,
} from '@saerta/domain';
import { type LoadedCorrections, resubmitted } from './load';

/** `sent`: ya está todo en Classroom. `changed`: se puso a mano un comentario anterior a este. */
type State = 'pending' | 'changed' | 'sent';

function stateOf({ passedAt }: Correction, { comment, grade }: Sendable, gradeMatch: Match): State {
  const received = comment !== 'ready' && comment !== 'doubt' && (grade === 'returned' || grade === 'none');
  const something = comment !== 'none' || grade !== 'none';
  if (received && something && gradeMatch !== 'different' && gradeMatch !== 'missing') return 'sent';
  return passedAt && comment === 'ready' ? 'changed' : 'pending';
}

/** El color de la ficha. Lo que ya ha llegado sin nota que comparar también está bien. */
function statusOf(state: State, matches: Match[], alert: boolean, unread: boolean): Placement {
  const found = placement(matches, alert || state === 'changed');
  if (found === 'check') return found;
  // Sin poder leer la rúbrica no se sabe si coincide.
  if (unread) return 'none';
  return matches.every((m) => m === 'none') && state !== 'pending' ? 'same' : found;
}

/** Lo validado, comparado con lo que hay en Classroom. */
export function handedWorks(loaded: LoadedCorrections) {
  const { rubric, submissions, students, rows, of } = loaded;
  const criteria = rubric.status === 'ok' ? rubric.rubric.criteria : [];
  const byId = new Map(rows.map((row) => [row.submissionId, row]));
  // En el orden de la clase, como en Classroom.
  return withStudents(submissions, students).flatMap((submission) => {
    const row = byId.get(submission.id);
    const correction = row && of(row);
    if (!row || !correction?.validation) return [];
    const { validation } = correction;
    const match = compareWithClassroom(validation, submission);
    const chosen = new Map(validation.levels.map((l) => [l.criterionId, l]));
    const known = criteria.flatMap((criterion) => {
      const { id, title, levels } = criterion;
      const mine = chosen.get(id);
      if (!mine) return [];
      const level = levels.find((l) => l.id === mine.levelId)?.title ?? null;
      const { points, manualPoints } = mine;
      const max = criterionMax(criterion);
      return [{ id, title, level, points, max, manualPoints, match: match.criteria.get(id) ?? 'none' }];
    });
    const rubricChanged = rubric.status !== 'unavailable' && known.length < validation.levels.length;
    const again = resubmitted(loaded, row);
    const returned = submission.status === 'returned';
    const matches = [match.grade, ...known.map((c) => c.match)];
    const sendable: Sendable = {
      comment: commentState(correction),
      grade: gradeState({
        grade: validation.grade,
        returned,
        clear: rubric.status !== 'unavailable' && !rubricChanged,
        matches,
      }),
      resubmitted: again,
    };
    const state = stateOf(correction, sendable, match.grade);
    const alert = again || rubricChanged || sendable.comment === 'doubt';
    const unread = rubric.status === 'unavailable' && validation.levels.length > 0;
    return [
      {
        code: row.code,
        submissionId: submission.id,
        turnedIn: submission.status !== 'missing',
        name: row.name,
        link: row.link,
        version: validation.at.toISOString(),
        state,
        status: statusOf(state, matches, alert, unread),
        grade: validation.grade,
        gradeMatch: match.grade,
        criteria: known,
        rubricChanged,
        comment: showName(validation.comment, row.given),
        resubmitted: again,
        returned,
        sendable,
        phase: phaseOf(sendable, { matches, returned, alert: rubricChanged }),
        ships: {
          both: shipping(sendable, 'both'),
          comment: shipping(sendable, 'comment'),
          grade: shipping(sendable, 'grade'),
        },
      },
    ];
  });
}
