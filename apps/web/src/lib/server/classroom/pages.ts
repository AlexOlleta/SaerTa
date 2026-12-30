// Lo que enseña cada pantalla de la fase 1, leído de Classroom en el momento.
import {
  type Course,
  countSubmissions,
  deliveryState,
  draftState,
  givenName,
  latestDueFirst,
  punctuality,
  type Rubric,
  rubricMaxPoints,
  rubricResults,
  type StudentSubmission,
  type SubmissionCounts,
  taskStatus,
  withStudents,
} from '@saerta/domain';
import { type ClassroomClient, ClassroomError } from '@saerta/integrations';
import { formatDateTime } from '#lib/format.ts';
import type { ConnectReason } from './connect.ts';

export async function loadCoursePage(client: ClassroomClient, token: string, courseId: string, now: Date) {
  // Primero, que sea docente de la clase; después, lo demás.
  const course = await client.getCourse(token, courseId);
  const [work, turnedIn] = await Promise.all([
    client.listCourseWork(token, course.id),
    client.countTurnedIn(token, course.id),
  ]);
  return {
    course,
    work: latestDueFirst(work).map((w) => ({
      id: w.id,
      title: w.title,
      kind: w.kind,
      due: formatDateTime(w.dueAt),
      maxPoints: w.maxPoints,
      turnedIn: turnedIn.get(w.id) ?? 0,
      status: taskStatus(w.dueAt, turnedIn.get(w.id) ?? 0, now),
    })),
  };
}

export type RubricState =
  | { status: 'none' | 'unavailable' }
  | { status: 'ok'; rubric: Rubric; maxPoints: number | null };

/** Un fallo al leer la rúbrica no esconde las entregas, pero se dice. */
export async function loadRubric(client: ClassroomClient, token: string, courseId: string, workId: string) {
  try {
    const rubric = await client.getRubric(token, courseId, workId);
    const state: RubricState = rubric
      ? { status: 'ok', rubric, maxPoints: rubricMaxPoints(rubric) }
      : { status: 'none' };
    return state;
  } catch (error) {
    if (!(error instanceof ClassroomError) || error.code === 'unauthorized') throw error;
    console.warn('classroom: rúbrica no disponible', error.code);
    return { status: 'unavailable' } satisfies RubricState;
  }
}

function submissionView(s: StudentSubmission, rubric: Rubric | null, dueAt: Date | null, now: Date) {
  return {
    id: s.id,
    name: s.student?.fullName ?? null,
    given: s.student && givenName(s.student),
    state: deliveryState(s, dueAt, now),
    reclaimed: s.reclaimed,
    punctuality: punctuality({ dueAt }, s),
    link: s.link,
    attachments: s.attachments,
    answer: s.answer,
    grade: s.status === 'returned' ? (s.assignedGrade ?? s.draftGrade) : s.draftGrade,
    draft: s.status !== 'returned' || s.assignedGrade === null,
    rubric: rubric ? rubricResults(rubric, s) : [],
  };
}

export async function loadTaskPage(
  client: ClassroomClient,
  token: string,
  { courseId, workId }: { courseId: string; workId: string },
  now: Date,
) {
  const course: Course = await client.getCourse(token, courseId);
  const [work, students, submissions, rubric] = await Promise.all([
    client.getCourseWork(token, course.id, workId),
    client.listStudents(token, course.id),
    client.listSubmissions(token, course.id, workId),
    loadRubric(client, token, course.id, workId),
  ]);
  const { dueAt, createdAt: _createdAt, ...rest } = work;
  const scored = rubric.status === 'ok' ? rubric.rubric : null;
  const views = withStudents(submissions, students).map((s) => submissionView(s, scored, dueAt, now));
  const counts: SubmissionCounts = countSubmissions(views.map(({ state }) => ({ status: state })));
  return {
    course,
    work: { ...rest, due: formatDateTime(dueAt) },
    rubric,
    counts,
    /** Con nota en borrador, a falta de devolver. */
    drafts: submissions.filter((s) => draftState(s) === 'ready').length,
    submissions: views,
  };
}

export type ReadFailure =
  | { kind: 'notFound' }
  /** El token ya no vale: hay que olvidarlo y volver a conectar. */
  | { kind: 'connect'; reason: ConnectReason; forget: boolean }
  | { kind: 'failed' };

/** Qué hacer si Classroom falla. `inCourse`: Google también da 403 a quien pide una clase ajena. */
export function readFailure(error: unknown, inCourse: boolean): ReadFailure {
  if (!(error instanceof ClassroomError)) return { kind: 'failed' };
  switch (error.code) {
    case 'not_found':
      return { kind: 'notFound' };
    case 'forbidden':
      return inCourse ? { kind: 'notFound' } : { kind: 'connect', reason: 'bloqueado', forget: false };
    case 'unauthorized':
      return { kind: 'connect', reason: 'error', forget: true };
    default:
      return { kind: 'failed' };
  }
}
