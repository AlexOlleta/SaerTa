import { describe, expect, it } from 'vitest';
import type { CourseWork, Rubric, Student, Submission } from './classroom';
import {
  countSubmissions,
  deliveryState,
  draftState,
  hasWork,
  latestDueFirst,
  rubricMaxPoints,
  rubricResults,
  taskStatus,
  withStudents,
} from './submissions';

const submission = (overrides: Partial<Submission> = {}): Submission => ({
  id: 'e1',
  studentId: 'a1',
  status: 'turnedIn',
  late: false,
  reclaimed: false,
  turnedInAt: null,
  draftGrade: null,
  draftedAt: null,
  assignedGrade: null,
  link: null,
  attachments: [],
  answer: null,
  rubricGrades: [],
  ...overrides,
});
const student = (id: string, given: string, familyName: string): Student => ({
  id,
  fullName: `${given} ${familyName}`,
  familyName,
});
const level = (id: string, points: number | null, title = id) => ({ id, title, description: '', points });
const rubric: Rubric = {
  criteria: [
    { id: 'c1', title: 'Contenido', description: '', levels: [level('n1', 1), level('n4', 4, 'Excelente')] },
    { id: 'c2', title: 'Ortografía', description: '', levels: [level('m3', 3, ''), level('m0', 0)] },
  ],
};

describe('hasWork', () => {
  const file = { kind: 'drive' as const, title: 'x', link: '' };
  it('is true only for something turned in that can be downloaded', () => {
    expect(hasWork({ status: 'turnedIn', attachments: [file], answer: null })).toBe(true);
    expect(hasWork({ status: 'returned', attachments: [], answer: 'sí' })).toBe(true);
    expect(hasWork({ status: 'turnedIn', attachments: [], answer: null })).toBe(false);
    expect(hasWork({ status: 'turnedIn', attachments: [], answer: ' ' })).toBe(false);
    expect(hasWork({ status: 'missing', attachments: [file], answer: 'sí' })).toBe(false);
  });
});

describe('countSubmissions', () => {
  it('counts each status and the total', () => {
    const list = (['missing', 'turnedIn', 'assigned', 'turnedIn', 'returned'] as const).map((status) => ({ status }));
    expect(countSubmissions(list)).toEqual({ all: 5, assigned: 1, missing: 1, turnedIn: 2, returned: 1 });
    expect(countSubmissions([])).toEqual({ all: 0, assigned: 0, missing: 0, turnedIn: 0, returned: 0 });
  });
});

describe('deliveryState', () => {
  const due = new Date('2026-10-09T21:59:00Z');
  const state = (status: Submission['status'], dueAt: Date | null, now: string) =>
    deliveryState({ status }, dueAt, new Date(now));

  it('is only missing once the due date has passed', () => {
    expect(state('missing', due, '2026-10-09T21:58:59Z')).toBe('assigned');
    expect(state('missing', due, '2026-10-09T21:59:00Z')).toBe('missing');
    expect(state('missing', null, '2027-01-01T00:00:00Z')).toBe('assigned');
  });

  it('what was turned in or returned does not depend on the date', () => {
    for (const status of ['turnedIn', 'returned'] as const) {
      expect(state(status, due, '2026-10-01T00:00:00Z')).toBe(status);
      expect(state(status, null, '2026-10-01T00:00:00Z')).toBe(status);
    }
  });
});

describe('withStudents', () => {
  it('sorts by family name and then full name, with Spanish rules, and leaves former students last', () => {
    const students = [
      student('a1', 'Zoe', 'Álvarez'),
      student('a2', 'Ana', 'Ñíguez'),
      student('a3', 'Ana', 'Ortega'),
      student('a4', 'Ana', 'Álvarez'),
      student('a5', 'Ana', 'Navarro'),
    ];
    const list = ['ex', 'a3', 'a2', 'a1', 'ex2', 'a5', 'a4'].map((studentId) => submission({ studentId }));
    expect(withStudents(list, students).map((s) => s.student?.id ?? null)).toEqual([
      'a4',
      'a1',
      'a5',
      'a2',
      'a3',
      null,
      null,
    ]);
  });
});

describe('draftState', () => {
  const [before, after] = [new Date('2026-10-09T08:00:00Z'), new Date('2026-10-10T08:00:00Z')];
  const state = (change: Partial<Submission>) => draftState(submission({ draftGrade: 7, ...change }));

  it('is ready with a draft grade not returned yet, also for who has not turned in', () => {
    expect(state({})).toBe('ready');
    expect(state({ status: 'missing' })).toBe('ready');
    expect(state({ draftGrade: 0 })).toBe('ready');
    expect(state({ turnedInAt: before, draftedAt: after })).toBe('ready');
    expect(state({ turnedInAt: after, draftedAt: after })).toBe('ready');
    expect(state({ turnedInAt: after })).toBe('ready');
    expect(state({ draftedAt: before, turnedInAt: null })).toBe('ready');
  });

  it('there is none without a grade or once returned', () => {
    expect(state({ draftGrade: null })).toBe('none');
    expect(state({ status: 'returned' })).toBe('none');
  });

  it('is old if turned in after it, or already returned with that grade', () => {
    expect(state({ turnedInAt: after, draftedAt: before })).toBe('old');
    expect(state({ assignedGrade: 7 })).toBe('old');
    expect(state({ assignedGrade: 5 })).toBe('ready');
  });
});

describe('taskStatus', () => {
  const due = new Date('2026-10-09T21:59:00Z');
  it('waits until the deadline, or without one, whatever has been turned in', () => {
    for (const turnedIn of [0, 3]) {
      expect(taskStatus(null, turnedIn, due)).toBe('waiting');
      expect(taskStatus(due, turnedIn, new Date(due.getTime() - 1))).toBe('waiting');
    }
  });

  it('is pending after it until everything is returned', () => {
    expect(taskStatus(due, 1, due)).toBe('pending');
    expect(taskStatus(due, 0, due)).toBe('done');
  });
});

describe('latestDueFirst', () => {
  const date = (day: number | null) => (day === null ? null : new Date(Date.UTC(2026, 9, day)));
  const work = (id: string, due: number | null, created: number | null) =>
    ({ id, dueAt: date(due), createdAt: date(created) }) as CourseWork;
  const sorted = (list: CourseWork[]) => latestDueFirst(list).map((w) => w.id);

  it('sorts by due date, whatever the creation date; no due date goes last', () => {
    const list = [work('none', null, 20), work('early', 5, 4), work('late', 9, 1)];
    expect(sorted(list)).toEqual(['late', 'early', 'none']);
    expect(sorted([...list].reverse())).toEqual(['late', 'early', 'none']);
    expect(list[0]?.id).toBe('none');
  });

  it('puts the newest first when the due date is the same or missing', () => {
    const list = [work('a', 9, 1), work('b', 9, 3), work('c', null, null), work('d', null, 2), work('e', null, 7)];
    expect(sorted(list)).toEqual(['b', 'a', 'e', 'd', 'c']);
    expect(sorted([...list].reverse())).toEqual(['b', 'a', 'e', 'd', 'c']);
  });
});

describe('rubricMaxPoints', () => {
  it('adds the best level of each criterion', () => {
    expect(rubricMaxPoints(rubric)).toBe(7);
  });

  it('is null without criteria or when a criterion has no points', () => {
    expect(rubricMaxPoints({ criteria: [] })).toBeNull();
    const unscored = { id: 'c3', title: 'Actitud', description: '', levels: [level('x', null)] };
    expect(rubricMaxPoints({ criteria: [...rubric.criteria, unscored] })).toBeNull();
  });
});

describe('rubricResults', () => {
  const results = (rubricGrades: Submission['rubricGrades']) => rubricResults(rubric, submission({ rubricGrades }));

  it('follows the rubric order and names the level', () => {
    expect(
      results([
        { criterionId: 'c2', levelId: 'm3', points: 3 },
        { criterionId: 'c1', levelId: 'n4', points: 4 },
      ]),
    ).toEqual([
      { criterion: 'Contenido', level: 'Excelente', points: 4 },
      { criterion: 'Ortografía', level: null, points: 3 },
    ]);
  });

  it('keeps points given without a level, a zero, and takes the level points when none are given', () => {
    expect(results([{ criterionId: 'c1', levelId: null, points: 2.5 }])).toEqual([
      { criterion: 'Contenido', level: null, points: 2.5 },
    ]);
    expect(results([{ criterionId: 'c2', levelId: 'm0', points: 0 }])).toMatchObject([{ points: 0 }]);
    expect(results([{ criterionId: 'c1', levelId: 'n1', points: null }])).toMatchObject([{ points: 1 }]);
  });

  it('keeps a grade whose level is no longer in the rubric', () => {
    expect(results([{ criterionId: 'c1', levelId: 'borrado', points: null }])).toEqual([
      { criterion: 'Contenido', level: null, points: null },
    ]);
  });

  it('skips empty grades and criteria that are not in the rubric', () => {
    expect(
      results([
        { criterionId: 'c1', levelId: null, points: null },
        { criterionId: 'otro', levelId: 'n1', points: 1 },
      ]),
    ).toEqual([]);
  });
});
