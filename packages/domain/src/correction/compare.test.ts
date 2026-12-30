import { describe, expect, it } from 'vitest';
import { compareWithClassroom, placement } from './compare';

const empty = { draftGrade: null, assignedGrade: null, rubricGrades: [] };
const chosen = (levelId: string | null, points: number | null) => [
  { criterionId: 'k', levelId, points, manualPoints: false },
];

describe('compareWithClassroom', () => {
  it.each([
    [null, null, null, 'none'],
    [null, 5, 5, 'none'],
    [5, null, null, 'missing'],
    [5, 5, null, 'same'],
    [5, null, 5, 'same'],
    // El borrador es lo último que se ha escrito.
    [5, 5, 4, 'same'],
    [5, 4, 5, 'different'],
    [0, null, null, 'missing'],
    [0, 0, null, 'same'],
  ])('grade %s with draft %s and returned %s is %s', (grade, draftGrade, assignedGrade, expected) => {
    expect(compareWithClassroom({ grade, levels: [] }, { ...empty, draftGrade, assignedGrade }).grade).toBe(expected);
  });

  it.each([
    [chosen('n', 2), 'n', 2, 'same'],
    // Puntos escritos a mano: el nivel lo pone Classroom.
    [chosen(null, 1.5), 'n', 1.5, 'same'],
    [chosen('n', 1.5), 'n', 2, 'different'],
    [chosen('n', 2), 'n', null, 'missing'],
    [chosen('n', null), 'n', null, 'same'],
    [chosen('n', null), 'm', null, 'different'],
    [chosen('n', null), null, null, 'missing'],
  ])('criterion %o with level %s and points %s is %s', (levels, levelId, points, expected) => {
    const rubricGrades = [{ criterionId: 'k', levelId, points }];
    const { criteria } = compareWithClassroom({ grade: null, levels }, { ...empty, rubricGrades });
    expect([...criteria]).toEqual([['k', expected]]);
  });

  it('a criterion not graded in Classroom is missing', () => {
    const other = [{ criterionId: 'otro', levelId: 'n', points: 2 }];
    const { criteria } = compareWithClassroom(
      { grade: null, levels: chosen('n', 2) },
      { ...empty, rubricGrades: other },
    );
    expect(criteria.get('k')).toBe('missing');
  });
});

it('sums up a whole work in one status', () => {
  expect(placement([], false)).toBe('none');
  expect(placement(['none', 'missing', 'missing'], false)).toBe('none');
  expect(placement(['none', 'same', 'same'], false)).toBe('same');
  expect(placement(['same', 'missing'], false)).toBe('check');
  expect(placement(['same', 'different'], false)).toBe('check');
  expect(placement(['different'], false)).toBe('check');
  expect(placement(['same'], true)).toBe('check');
  expect(placement([], true)).toBe('check');
});
