import type { Course, Submission } from '@saerta/domain';
import { type ClassroomClient, ClassroomError, type ClassroomErrorCode } from '@saerta/integrations';
import { describe, expect, it, vi } from 'vitest';
import { submissionFilter } from '#lib/submission-filter.ts';
import { loadCoursePage, loadTaskPage, readFailure } from './pages';

const course: Course = {
  id: 'c1',
  name: 'Lengua',
  section: '',
  link: 'https://classroom.google.com/c/x',
  folderLink: null,
};
const work = (id: string, day: number) => ({
  id,
  title: id,
  description: '',
  kind: 'assignment' as const,
  link: null,
  createdAt: new Date(Date.UTC(2026, 9, day)),
  dueAt: new Date('2026-10-09T21:59:00Z'),
  maxPoints: 10,
  materials: [],
  folderLink: null,
});
const submission = (studentId: string, rest: Partial<Submission>): Submission => ({
  id: `e-${studentId}`,
  studentId,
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
  ...rest,
});
const rubric = {
  criteria: [
    { id: 'k', title: 'Contenido', description: '', levels: [{ id: 'n', title: 'Bien', description: '', points: 4 }] },
  ],
};

function client(overrides: Partial<ClassroomClient> = {}): ClassroomClient {
  return {
    listCourses: async () => [course],
    getCourse: async () => course,
    listStudents: async () => [
      { id: 'a1', fullName: 'Leo Ruiz', familyName: 'Ruiz' },
      { id: 'a2', fullName: 'Ana Gil', familyName: 'Gil' },
    ],
    listCourseWork: async () => [{ ...work('vieja', 9), dueAt: new Date('2026-10-02T21:59:00Z') }, work('nueva', 5)],
    getCourseWork: async () => work('t1', 1),
    countTurnedIn: async () => new Map([['vieja', 3]]),
    listSubmissions: async () => [
      submission('a1', { draftGrade: 4, rubricGrades: [{ criterionId: 'k', levelId: 'n', points: 4 }] }),
      submission('a2', { status: 'returned', draftGrade: 6, assignedGrade: 5 }),
      submission('ex', { status: 'missing' }),
    ],
    getRubric: async () => rubric,
    ...overrides,
  };
}
const failing = (code: ClassroomErrorCode) => async () => {
  throw new ClassroomError(code);
};
const task = (c: ClassroomClient, now = '2026-10-20T08:00:00Z') =>
  loadTaskPage(c, 't', { courseId: 'c1', workId: 't1' }, new Date(now));

describe('loadCoursePage', () => {
  it('lists the tasks by due date, latest first, with their turned-in count', async () => {
    const page = await loadCoursePage(client(), 't', 'c1', new Date('2026-10-20T08:00:00Z'));
    expect(page.work.map((w) => [w.id, w.turnedIn, w.status])).toEqual([
      ['nueva', 0, 'done'],
      ['vieja', 3, 'pending'],
    ]);
    expect(page.work[0]?.due).toMatch(/23:59/);
  });
});

describe('no puedo ver lo de otro', () => {
  it('reads nothing else when the course is not mine', async () => {
    const read = vi.fn(failing('classroom_failed'));
    const other = client({
      getCourse: failing('not_found'),
      listCourseWork: read,
      countTurnedIn: read,
      getCourseWork: read,
      listStudents: read,
      listSubmissions: read,
      getRubric: read,
    });
    await expect(loadCoursePage(other, 't', 'c1', new Date())).rejects.toMatchObject({ code: 'not_found' });
    await expect(task(other)).rejects.toMatchObject({ code: 'not_found' });
    expect(read).not.toHaveBeenCalled();
  });
});

describe('loadTaskPage', () => {
  it('counts the draft grades still to return', async () => {
    const listSubmissions = async () => [
      submission('a', { draftGrade: 5 }),
      submission('b', { draftGrade: 6, status: 'returned', assignedGrade: 6 }),
      submission('c', {}),
    ];
    expect((await task(client({ listSubmissions }))).drafts).toBe(1);
  });

  it('shows submissions by family name with draft or returned grade and rubric', async () => {
    const page = await task(client());
    expect(page.submissions).toMatchObject([
      { name: 'Ana Gil', grade: 5, draft: false, rubric: [] },
      { name: 'Leo Ruiz', grade: 4, draft: true, rubric: [{ criterion: 'Contenido', level: 'Bien', points: 4 }] },
      { name: null, grade: null },
    ]);
    expect(page.rubric).toMatchObject({ status: 'ok', maxPoints: 4 });
    // Los identificadores de cuenta de Google del alumnado no llegan al navegador.
    expect(JSON.stringify(page.submissions)).not.toContain('studentId');
  });

  it('sends every submission, whatever the filter, with its counts', async () => {
    const page = await task(client());
    expect(page.submissions.map((s) => s.state)).toEqual(['returned', 'turnedIn', 'missing']);
    expect(page.counts).toEqual({ all: 3, assigned: 0, missing: 1, turnedIn: 1, returned: 1 });
    const before = await task(client(), '2026-10-01T08:00:00Z');
    expect(before.counts).toEqual({ all: 3, assigned: 1, missing: 0, turnedIn: 1, returned: 1 });
  });

  it('tells "no rubric" from "could not read it"', async () => {
    expect((await task(client({ getRubric: async () => null }))).rubric).toEqual({ status: 'none' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = await task(client({ getRubric: failing('forbidden') }));
    warn.mockRestore();
    expect(page.rubric).toEqual({ status: 'unavailable' });
    expect(page.submissions).toHaveLength(3);
    await expect(task(client({ getRubric: failing('unauthorized') }))).rejects.toMatchObject({ code: 'unauthorized' });
  });
});

describe('readFailure', () => {
  const of = (code: ClassroomErrorCode, inCourse: boolean) => readFailure(new ClassroomError(code), inCourse);

  it('a course that is not mine looks like one that does not exist', () => {
    expect(of('not_found', true)).toEqual({ kind: 'notFound' });
    expect(of('forbidden', true)).toEqual({ kind: 'notFound' });
  });

  it('a block by the school is explained; a dead token is forgotten; the rest is a failure', () => {
    expect(of('forbidden', false)).toEqual({ kind: 'connect', reason: 'bloqueado', forget: false });
    expect(of('unauthorized', true)).toEqual({ kind: 'connect', reason: 'error', forget: true });
    expect(of('classroom_failed', true)).toEqual({ kind: 'failed' });
    expect(readFailure(new Error('x'), true)).toEqual({ kind: 'failed' });
  });
});

it('submissionFilter reads the address and ignores unknown values', () => {
  const filter = (q: string) => submissionFilter(new URL(`http://localhost/x${q}`));
  expect(['', '?estado=entregadas', '?estado=sin-entregar', '?estado=devueltas', '?estado=x'].map(filter)).toEqual([
    'all',
    'turnedIn',
    'missing',
    'returned',
    'all',
  ]);
});
