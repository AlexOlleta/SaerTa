// Respuestas de la API de Classroom: se validan y se convierten a los tipos del dominio.
import type {
  Course,
  CourseWork,
  CourseWorkKind,
  Resource,
  ResourceKind,
  Rubric,
  Student,
  Submission,
  SubmissionStatus,
} from '@saerta/domain';
import { z } from 'zod';

export const CLASSROOM_ID = /^[A-Za-z0-9_-]{1,200}$/;
const id = z.string().regex(CLASSROOM_ID);
const text = z.string().default('');
const points = z.number().nonnegative().nullable().default(null);

/** Solo `http(s)`: el alumnado puede adjuntar cualquier dirección. */
const webLink = z
  .url({ protocol: /^https?$/ })
  .nullable()
  .catch(null)
  .default(null);
/** Enlaces que da Google; otro sitio es una respuesta inválida. */
const googleLink = (host: RegExp) => z.url({ protocol: /^https$/, hostname: host });
const classroomLink = googleLink(/^classroom\.google\.com$/);
const driveLink = googleLink(/^drive\.google\.com$/);

export const courseSchema = z
  .object({
    id,
    name: z.string().min(1),
    section: text,
    alternateLink: classroomLink,
    // Un enlace raro deja sin carpeta, no sin clase.
    teacherFolder: z.object({ alternateLink: driveLink }).nullable().catch(null).default(null),
  })
  .transform(
    (c): Course => ({
      id: c.id,
      name: c.name,
      section: c.section,
      link: c.alternateLink,
      folderLink: c.teacherFolder?.alternateLink ?? null,
    }),
  );

export const studentSchema = z
  .object({ userId: id, profile: z.object({ name: z.object({ fullName: text, familyName: text }) }) })
  .transform((s): Student => ({ id: s.userId, ...s.profile.name }));

const video = z.object({ title: text, alternateLink: webLink });
const driveFile = video.extend({ id: id.optional() });
const resourceFields = {
  youtubeVideo: video.optional(),
  youTubeVideo: video.optional(),
  link: z.object({ title: text, url: webLink }).optional(),
  form: z.object({ title: text, formUrl: webLink }).optional(),
};
type RawLink = {
  id?: string | undefined;
  title: string;
  alternateLink?: string | null;
  url?: string | null;
  formUrl?: string | null;
};

function resource(kind: ResourceKind, raw: RawLink | undefined): Resource[] {
  if (!raw) return [];
  const link = raw.alternateLink ?? raw.url ?? raw.formUrl ?? null;
  return [{ kind, title: raw.title, link, ...(raw.id ? { fileId: raw.id } : {}) }];
}

type RawResource = Partial<Record<'youtubeVideo' | 'youTubeVideo' | 'link' | 'form', RawLink | undefined>>;
const otherResources = (raw: RawResource) => [
  ...resource('video', raw.youtubeVideo ?? raw.youTubeVideo),
  ...resource('link', raw.link),
  ...resource('form', raw.form),
];

// En los materiales, el fichero va un nivel más adentro que en las entregas.
const materialSchema = z
  .object({ driveFile: z.object({ driveFile: driveFile.optional() }).optional(), ...resourceFields })
  .transform((m) => [...resource('drive', m.driveFile?.driveFile), ...otherResources(m)]);
const attachmentSchema = z
  .object({ driveFile: driveFile.optional(), ...resourceFields })
  .transform((a) => [...resource('drive', a.driveFile), ...otherResources(a)]);

const dueDate = z.object({ year: z.number().int(), month: z.number().int(), day: z.number().int() });
const dueTime = z.object({ hours: z.number().int().default(0), minutes: z.number().int().default(0) });

/** Classroom da la fecha en UTC; sin hora, las 23:59. */
function dueAt(date: z.infer<typeof dueDate> | undefined, time: z.infer<typeof dueTime> | undefined): Date | null {
  if (!date) return null;
  const { hours, minutes } = time ?? { hours: 23, minutes: 59 };
  return new Date(Date.UTC(date.year, date.month - 1, date.day, hours, minutes));
}

const workKinds: Record<string, CourseWorkKind> = {
  ASSIGNMENT: 'assignment',
  SHORT_ANSWER_QUESTION: 'shortAnswer',
  MULTIPLE_CHOICE_QUESTION: 'multipleChoice',
};

export const courseWorkSchema = z
  .object({
    id,
    title: z.string(),
    description: text,
    workType: z.enum(['ASSIGNMENT', 'SHORT_ANSWER_QUESTION', 'MULTIPLE_CHOICE_QUESTION']),
    alternateLink: classroomLink.nullable().default(null),
    creationTime: z.iso.datetime({ offset: true }).nullable().default(null),
    dueDate: dueDate.optional(),
    dueTime: dueTime.optional(),
    maxPoints: points,
    materials: z.array(materialSchema).default([]),
    assignment: z
      .object({ studentWorkFolder: z.object({ alternateLink: driveLink.nullable().default(null) }).optional() })
      .optional(),
  })
  .transform(
    (w): CourseWork => ({
      id: w.id,
      title: w.title,
      description: w.description,
      kind: workKinds[w.workType] ?? 'assignment',
      link: w.alternateLink,
      createdAt: w.creationTime ? new Date(w.creationTime) : null,
      dueAt: dueAt(w.dueDate, w.dueTime),
      // Cero equivale a "sin calificación".
      maxPoints: w.maxPoints || null,
      materials: w.materials.flat(),
      folderLink: w.assignment?.studentWorkFolder?.alternateLink ?? null,
    }),
  );

const statuses: Record<string, SubmissionStatus> = {
  NEW: 'missing',
  CREATED: 'missing',
  RECLAIMED_BY_STUDENT: 'missing',
  TURNED_IN: 'turnedIn',
  STUDENT_EDITED_AFTER_TURN_IN: 'turnedIn',
  RETURNED: 'returned',
};
const rubricGrades = z
  .record(z.string(), z.object({ criterionId: z.string().optional(), levelId: text, points }))
  .default({})
  .transform((grades) =>
    Object.entries(grades).map(([key, g]) => ({
      criterionId: g.criterionId || key,
      levelId: g.levelId || null,
      points: g.points,
    })),
  );
const answer = z.object({ answer: text }).optional();

const timestamp = z.iso.datetime({ offset: true });
const turnedIn = z
  .object({ stateHistory: z.object({ state: z.literal('TURNED_IN'), stateTimestamp: timestamp }) })
  .transform((e) => Date.parse(e.stateHistory.stateTimestamp));
const drafted = z
  .object({
    gradeHistory: z.object({
      gradeChangeType: z.literal('DRAFT_GRADE_POINTS_EARNED_CHANGE'),
      gradeTimestamp: timestamp,
    }),
  })
  .transform((e) => Date.parse(e.gradeHistory.gradeTimestamp));
/** Entregas anteriores y cambios de nota. Es un dato de más: si llega raro, no esconde la entrega. */
const history = z
  .array(z.unknown())
  .catch([])
  .transform((entries) => {
    const last = (kind: z.ZodType<number>) => {
      const times = entries.flatMap((entry) => kind.safeParse(entry).data ?? []);
      return times.length > 0 ? new Date(Math.max(...times)) : null;
    };
    return { turnedInAt: last(turnedIn), draftedAt: last(drafted) };
  });

export const submissionSchema = z
  .object({
    id,
    userId: id,
    // Un estado que no conocemos es un error, no "sin entregar".
    state: z.string().refine((s) => s in statuses),
    late: z.boolean().default(false),
    submissionHistory: history,
    draftGrade: points,
    assignedGrade: points,
    alternateLink: classroomLink.nullable().default(null),
    assignmentSubmission: z.object({ attachments: z.array(attachmentSchema).default([]) }).optional(),
    shortAnswerSubmission: answer,
    multipleChoiceSubmission: answer,
    draftRubricGrades: rubricGrades,
    assignedRubricGrades: rubricGrades,
  })
  .transform(
    (s): Submission => ({
      id: s.id,
      studentId: s.userId,
      status: statuses[s.state] ?? 'missing',
      late: s.late,
      reclaimed: s.state === 'RECLAIMED_BY_STUDENT',
      turnedInAt: s.submissionHistory.turnedInAt,
      draftGrade: s.draftGrade,
      draftedAt: s.submissionHistory.draftedAt,
      assignedGrade: s.assignedGrade,
      link: s.alternateLink,
      attachments: s.assignmentSubmission?.attachments.flat() ?? [],
      answer: (s.shortAnswerSubmission ?? s.multipleChoiceSubmission)?.answer || null,
      rubricGrades: s.draftRubricGrades.length > 0 ? s.draftRubricGrades : s.assignedRubricGrades,
    }),
  );

const levelSchema = z.object({ id, title: text, description: text, points });
export const rubricSchema = z.object({
  criteria: z
    .array(z.object({ id, title: text, description: text, levels: z.array(levelSchema).default([]) }))
    .default([]),
}) satisfies z.ZodType<Rubric>;
