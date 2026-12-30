import type { Course, CourseWork, Rubric, Student, Submission } from '@saerta/domain';

// Google Classroom del propio docente, solo lectura (docs/specs/fase-1.md).
const SCOPE = 'https://www.googleapis.com/auth/';
export const CLASSROOM_SCOPES = [
  `${SCOPE}classroom.courses.readonly`,
  /** Tareas, entregas y rúbricas de las clases en las que es docente. */
  `${SCOPE}classroom.coursework.students.readonly`,
  /** Nombres del alumnado y comprobar que es docente de la clase. */
  `${SCOPE}classroom.rosters.readonly`,
] as const;

export type ClassroomErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'classroom_failed'
  | 'invalid_response'
  | 'too_many';

/** Error de Classroom sin el cuerpo de la respuesta (puede contener datos de personas). */
export class ClassroomError extends Error {
  constructor(
    readonly code: ClassroomErrorCode,
    readonly status?: number,
  ) {
    super(`Google Classroom: ${code}${status === undefined ? '' : ` (HTTP ${status})`}`);
    this.name = 'ClassroomError';
  }
}

export interface ClassroomClient {
  /** Clases activas en las que es docente, por nombre. */
  listCourses(accessToken: string): Promise<Course[]>;
  /** Una clase en la que es docente. Si no lo es, `not_found`, aunque Google le deje leerla. */
  getCourse(accessToken: string, courseId: string): Promise<Course>;
  listStudents(accessToken: string, courseId: string): Promise<Student[]>;
  /** Tareas publicadas. */
  listCourseWork(accessToken: string, courseId: string): Promise<CourseWork[]>;
  getCourseWork(accessToken: string, courseId: string, workId: string): Promise<CourseWork>;
  /** Entregas sin devolver de cada tarea de la clase (id de la tarea → cuántas). */
  countTurnedIn(accessToken: string, courseId: string): Promise<Map<string, number>>;
  listSubmissions(accessToken: string, courseId: string, workId: string): Promise<Submission[]>;
  /** `null` si la tarea no tiene rúbrica. */
  getRubric(accessToken: string, courseId: string, workId: string): Promise<Rubric | null>;
}
