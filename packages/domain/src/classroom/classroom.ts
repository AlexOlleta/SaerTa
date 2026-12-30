// Clases, tareas y entregas de Classroom tal como las usa la app (docs/specs/fase-1.md).

export interface Course {
  id: string;
  name: string;
  section: string;
  link: string;
  /** Carpeta de la clase en Drive; Classroom no siempre la da. */
  folderLink: string | null;
}

export interface Student {
  id: string;
  fullName: string;
  familyName: string;
}

export type ResourceKind = 'drive' | 'link' | 'video' | 'form';

/** Material de una tarea o fichero de una entrega. `link` es `null` si no era una dirección `http(s)`. */
export interface Resource {
  kind: ResourceKind;
  title: string;
  link: string | null;
  /** Identificador en Drive, solo en los ficheros. */
  fileId?: string;
}

export type CourseWorkKind = 'assignment' | 'shortAnswer' | 'multipleChoice';

export interface CourseWork {
  id: string;
  title: string;
  description: string;
  kind: CourseWorkKind;
  link: string | null;
  createdAt: Date | null;
  dueAt: Date | null;
  /** `null`: sin calificación. */
  maxPoints: number | null;
  materials: Resource[];
  /** Carpeta de Drive con las entregas: enseña los nombres del alumnado (ADR 0004). */
  folderLink: string | null;
}

/** `missing`: sin entregar, también si el alumno la ha retirado. */
export type SubmissionStatus = 'missing' | 'turnedIn' | 'returned';

/** Lo que ve el docente, como en Classroom. `assigned`: sin entregar, pero todavía a tiempo. */
export type DeliveryState = SubmissionStatus | 'assigned';

export interface RubricGrade {
  criterionId: string;
  levelId: string | null;
  points: number | null;
}

export interface Submission {
  id: string;
  studentId: string;
  status: SubmissionStatus;
  late: boolean;
  /** La entregó y anuló la entrega. */
  reclaimed: boolean;
  /** Última vez que se entregó; `null` si Classroom no lo dice. */
  turnedInAt: Date | null;
  draftGrade: number | null;
  /** Último cambio de la nota en borrador; `null` si Classroom no lo dice. */
  draftedAt: Date | null;
  assignedGrade: number | null;
  link: string | null;
  attachments: Resource[];
  /** Respuesta de una pregunta corta o de opción múltiple. */
  answer: string | null;
  /** Puntuación en borrador si la hay; si no, la devuelta. */
  rubricGrades: RubricGrade[];
}

export interface RubricLevel {
  id: string;
  title: string;
  description: string;
  points: number | null;
}

export interface RubricCriterion {
  id: string;
  title: string;
  description: string;
  levels: RubricLevel[];
}

export interface Rubric {
  criteria: RubricCriterion[];
}
