import type { FileDownloadStore } from '@saerta/data';
import {
  countSubmissions,
  type DownloadedSubmission,
  deliveryState,
  givenName,
  hasWork,
  punctuality,
  submissionCode,
  type TaskKey,
  withStudents,
} from '@saerta/domain';
import type { ClassroomClient } from '@saerta/integrations';
import { formatDateTime } from '#lib/format.ts';

export interface TaskRequest {
  accessToken: string;
  owner: string;
  courseId: string;
  workId: string;
}

interface Deps {
  classroom: ClassroomClient;
  store: FileDownloadStore;
  now: () => Date;
}

const isKept = ({ files, notes }: { files: unknown[]; notes: unknown[] }) => files.length > 0 || notes.length > 0;

/** Si queda algún aviso que el docente no ha confirmado. */
export const needsReview = ({ notes, reviewed }: Pick<DownloadedSubmission, 'notes' | 'reviewed'>) =>
  notes.some((note) => !reviewed.includes(note));

/** Si hay algo que corregir: también cuentan los trabajos que solo dejaron un aviso. */
export async function isDownloaded(store: FileDownloadStore, key: TaskKey): Promise<boolean> {
  return (await store.find(key))?.submissions.some(isKept) ?? false;
}

/** Las entregas con código de una tarea, descargadas (`kept`) o no. Los nombres salen de Classroom, no del disco. */
export async function loadTaskRows({ classroom, store, now }: Deps, request: TaskRequest) {
  const { accessToken, owner } = request;
  const course = await classroom.getCourse(accessToken, request.courseId);
  const work = await classroom.getCourseWork(accessToken, course.id, request.workId);
  const [students, submissions, task] = await Promise.all([
    classroom.listStudents(accessToken, course.id),
    classroom.listSubmissions(accessToken, course.id, work.id),
    store.find({ owner, courseId: course.id, workId: work.id }),
  ]);
  const saved = new Map(task?.submissions.map((s) => [s.submissionId, s]));
  const rows = withStudents(submissions, students).flatMap((s) => {
    const row = saved.get(s.id);
    if (!task || !row) return [];
    const { files, notes, reviewed } = row;
    const sortName = s.student ? `${s.student.familyName} ${s.student.fullName}` : '\uffff';
    const code = submissionCode(task.number, row.code);
    const originals = s.attachments.map(({ kind, title, link }) => ({ kind, title, link }));
    const { id: submissionId, turnedInAt, link } = s;
    const name = s.student?.fullName ?? null;
    const given = s.student && givenName(s.student);
    const state = deliveryState(s, work.dueAt, now());
    const delivery = state === 'missing' || state === 'assigned' ? { status: state } : punctuality(work, s);
    return [
      {
        code,
        name,
        given,
        files,
        notes,
        reviewed,
        link,
        originals,
        answer: s.answer,
        submissionId,
        turnedInAt,
        sortName,
        punctuality: delivery,
        kept: isKept(row),
        hasWork: hasWork(s),
      },
    ];
  });
  return {
    course: { id: course.id, title: [course.name, course.section].filter(Boolean).join(' · ') },
    work,
    students,
    submissions,
    task,
    // Por código: el orden es el de la carpeta y no sigue la lista de clase.
    rows: rows.sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true })),
  };
}

export type TaskRows = Awaited<ReturnType<typeof loadTaskRows>>;

/** Lo que enseña la pantalla de descarga. */
export function downloadView(store: FileDownloadStore, { course, work, submissions, task, rows: all }: TaskRows) {
  const rows = all.filter((r) => r.kept);
  const { turnedIn, returned } = countSubmissions(submissions);
  return {
    course,
    work: { id: work.id, title: work.title },
    turnedIn,
    returned,
    rows: rows.map(({ code, name, files, notes, reviewed }) => ({ code, name, files, notes, reviewed })),
    folder: task && rows.some((r) => r.files.length > 0) ? store.folder(task.number) : null,
    downloadedAt: formatDateTime(task?.downloadedAt ?? null),
  };
}
