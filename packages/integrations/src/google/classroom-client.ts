import { z } from 'zod';
import { type ClassroomClient, ClassroomError } from './classroom';
import {
  CLASSROOM_ID,
  courseSchema,
  courseWorkSchema,
  rubricSchema,
  studentSchema,
  submissionSchema,
} from './classroom-schemas';

export const CLASSROOM_API = 'https://classroom.googleapis.com/v1';
/** Pasarse es un error, nunca una lista a medias. */
export const MAX_ITEMS = 5000;
const PAGE_SIZE = '100';
const TIMEOUT_MS = 20_000;

const COURSE_FIELDS = 'id,name,section,alternateLink,teacherFolder(alternateLink)';
const WORK_FIELDS =
  'id,title,description,workType,alternateLink,creationTime,dueDate,dueTime,maxPoints,materials,assignment';
const SUBMISSION_FIELDS =
  'id,userId,state,late,submissionHistory(stateHistory(state,stateTimestamp),gradeHistory(gradeTimestamp,gradeChangeType)),draftGrade,assignedGrade,alternateLink,assignmentSubmission,shortAnswerSubmission,' +
  'multipleChoiceSubmission,draftRubricGrades,assignedRubricGrades';

const collator = new Intl.Collator('es', { numeric: true });

function failure(status: number): ClassroomError {
  if (status === 401) return new ClassroomError('unauthorized', status);
  if (status === 403) return new ClassroomError('forbidden', status);
  return new ClassroomError(status === 404 ? 'not_found' : 'classroom_failed', status);
}

/** Dirección de la API. Un id con otra forma no llega a Google: no puede existir. */
function endpoint(segments: string[], params: Record<string, string>): URL {
  if (!segments.every((s) => CLASSROOM_ID.test(s))) throw new ClassroomError('not_found');
  const url = new URL(`${CLASSROOM_API}/${segments.join('/')}`);
  url.search = new URLSearchParams(params).toString();
  return url;
}

export function createClassroomClient(): ClassroomClient {
  async function get<T>(token: string, url: URL, schema: z.ZodType<T>): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new ClassroomError('classroom_failed');
    }
    if (!response.ok) throw failure(response.status);
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ClassroomError('invalid_response');
    return parsed.data;
  }

  /** Todas las páginas de `key`. */
  async function list<T>(
    token: string,
    segments: string[],
    key: string,
    item: z.ZodType<T>,
    fields: string,
    params: Record<string, string> = {},
  ): Promise<T[]> {
    const url = endpoint(segments, { ...params, pageSize: PAGE_SIZE, fields: `${key}(${fields}),nextPageToken` });
    const page = z.object({ items: z.array(item), next: z.string().min(1).optional() });
    const schema = z.preprocess((body) => {
      if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
      const raw = body as Record<string, unknown>;
      return { items: raw[key] ?? [], next: raw['nextPageToken'] };
    }, page);
    const items: T[] = [];
    for (;;) {
      const { items: more, next } = await get(token, url, schema);
      items.push(...more);
      if (items.length > MAX_ITEMS) throw new ClassroomError('too_many');
      if (!next) return items;
      url.searchParams.set('pageToken', next);
    }
  }

  const work = (courseId: string, workId: string, ...rest: string[]) => [
    'courses',
    courseId,
    'courseWork',
    workId,
    ...rest,
  ];

  return {
    async listCourses(token) {
      const params = { teacherId: 'me', courseStates: 'ACTIVE' };
      const courses = await list(token, ['courses'], 'courses', courseSchema, COURSE_FIELDS, params);
      return courses.sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.section, b.section));
    },

    async getCourse(token, courseId) {
      // Google deja leer clases ajenas a su alumnado y a administración: hay que ser docente de esta.
      const teacher = endpoint(['courses', courseId, 'teachers', 'me'], { fields: 'userId' });
      const course = endpoint(['courses', courseId], { fields: COURSE_FIELDS });
      const [result] = await Promise.all([
        get(token, course, courseSchema),
        get(token, teacher, z.object({ userId: z.string().min(1) })),
      ]);
      return result;
    },

    listStudents: (token, courseId) =>
      list(
        token,
        ['courses', courseId, 'students'],
        'students',
        studentSchema,
        'userId,profile/name(fullName,familyName)',
      ),

    listCourseWork: (token, courseId) =>
      list(token, ['courses', courseId, 'courseWork'], 'courseWork', courseWorkSchema, WORK_FIELDS),

    getCourseWork: (token, courseId, workId) =>
      get(token, endpoint(work(courseId, workId), { fields: WORK_FIELDS }), courseWorkSchema),

    async countTurnedIn(token, courseId) {
      const turnedIn = await list(
        token,
        work(courseId, '-', 'studentSubmissions'),
        'studentSubmissions',
        z.object({ courseWorkId: z.string() }),
        'courseWorkId',
        { states: 'TURNED_IN' },
      );
      const counts = new Map<string, number>();
      for (const { courseWorkId } of turnedIn) counts.set(courseWorkId, (counts.get(courseWorkId) ?? 0) + 1);
      return counts;
    },

    listSubmissions: (token, courseId, workId) =>
      list(
        token,
        work(courseId, workId, 'studentSubmissions'),
        'studentSubmissions',
        submissionSchema,
        SUBMISSION_FIELDS,
      ),

    async getRubric(token, courseId, workId) {
      const url = endpoint(work(courseId, workId, 'rubrics'), {});
      const { rubrics } = await get(token, url, z.object({ rubrics: z.array(rubricSchema).default([]) }));
      return rubrics[0] ?? null;
    },
  };
}
