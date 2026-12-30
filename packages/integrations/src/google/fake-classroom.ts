// Classroom falso del modo demo y los E2E. Solo acepta tokens del Google falso con todos los permisos.
import type { Course, CourseWork, Rubric, Student, Submission } from '@saerta/domain';
import { CLASSROOM_SCOPES, type ClassroomClient, ClassroomError } from './classroom';

export interface FakeCourseWork {
  work: CourseWork;
  rubric: Rubric | null;
  submissions: Submission[];
}

export interface FakeCourse {
  course: Course;
  /** Cuenta de Google del docente. */
  teacherSubject: string;
  students: Student[];
  work: FakeCourseWork[];
}

export function createFakeClassroom({
  courses,
  accessTokenSubject,
}: {
  courses: readonly FakeCourse[];
  accessTokenSubject: (accessToken: string, scope: string) => string | null;
}): ClassroomClient {
  function mine(token: string): FakeCourse[] {
    const subjects = new Set(CLASSROOM_SCOPES.map((scope) => accessTokenSubject(token, scope)));
    const [subject] = subjects;
    if (subjects.size !== 1 || !subject) throw new ClassroomError('unauthorized', 401);
    return courses.filter((c) => c.teacherSubject === subject);
  }
  function find(token: string, courseId: string): FakeCourse {
    const course = mine(token).find((c) => c.course.id === courseId);
    if (!course) throw new ClassroomError('not_found', 404);
    return course;
  }
  function findWork(token: string, courseId: string, workId: string): FakeCourseWork {
    const item = find(token, courseId).work.find((w) => w.work.id === workId);
    if (!item) throw new ClassroomError('not_found', 404);
    return item;
  }
  return {
    listCourses: async (token) => structuredClone(mine(token).map((c) => c.course)),
    getCourse: async (token, courseId) => structuredClone(find(token, courseId).course),
    listStudents: async (token, courseId) => structuredClone(find(token, courseId).students),
    listCourseWork: async (token, courseId) => structuredClone(find(token, courseId).work.map((w) => w.work)),
    getCourseWork: async (token, courseId, workId) => structuredClone(findWork(token, courseId, workId).work),
    countTurnedIn: async (token, courseId) =>
      new Map(
        find(token, courseId).work.map((w) => [w.work.id, w.submissions.filter((s) => s.status === 'turnedIn').length]),
      ),
    listSubmissions: async (token, courseId, workId) => structuredClone(findWork(token, courseId, workId).submissions),
    getRubric: async (token, courseId, workId) => structuredClone(findWork(token, courseId, workId).rubric),
  };
}
