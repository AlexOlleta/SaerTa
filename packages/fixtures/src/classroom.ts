import type { Course, CourseWork, Resource, Rubric, Student, Submission } from '@saerta/domain';
import { createDocx, createJpeg, createPdf, createPng } from './files';
import { FEMALE_NAMES, MALE_NAMES, SURNAMES } from './names';
import { createRandom, type Random } from './random';
import type { FixtureTeacher } from './teachers';

/** Fichero de Drive de una entrega, como lo daría Google al leerlo o exportarlo. */
export interface FixtureFile {
  id: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface FixtureWork {
  work: CourseWork;
  rubric: Rubric | null;
  submissions: Submission[];
  files: FixtureFile[];
}

export interface FixtureCourse {
  teacherId: string;
  course: Course;
  students: Student[];
  work: FixtureWork[];
}

const GIVEN_NAMES = [...FEMALE_NAMES, ...MALE_NAMES];
const COURSES = [
  { name: 'Lengua y Literatura', section: '2.º ESO A' },
  { name: 'Lengua y Literatura', section: '2.º ESO B' },
  { name: 'Taller de prensa', section: '' },
];
const FOLDER = 'https://drive.google.com/drive/folders/inventada';
const file = (title: string): Resource => ({ kind: 'drive', title, link: 'https://drive.google.com/file/d/inventado' });

/** Como los de verdad: el nombre está en el texto, en las propiedades o en los datos de la foto. */
function fileContent(title: string, { fullName }: Student, classmate: Student): Omit<FixtureFile, 'id'> {
  const lines = [
    fullName,
    `Trabajo hecho con ${classmate.fullName}.`,
    'El texto habla de un pueblo junto al mar.',
    'Contacto: alumnado@example.com',
  ];
  if (title.endsWith('.jpg')) return { mimeType: 'image/jpeg', bytes: createJpeg(fullName) };
  if (title.endsWith('.pdf')) return { mimeType: 'application/pdf', bytes: createPdf([]) };
  if (title.endsWith('.docx')) {
    const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    return { mimeType, bytes: createDocx(lines, fullName, createPng(240, 120, [15, 104, 112], fullName)) };
  }
  const markdown = `# Comentario de texto\n\n${lines.join('\n\n')}\n\n### Ideas principales\n\n* El **mar** como recuerdo\n* La vuelta a casa\n`;
  return { mimeType: 'application/vnd.google-apps.document', bytes: new TextEncoder().encode(markdown) };
}

const level = (id: string, title: string, points: number, description: string) => ({ id, title, points, description });
const RUBRIC: Rubric = {
  criteria: [
    {
      id: 'contenido',
      title: 'Contenido',
      description: 'Responde a lo que pide el enunciado.',
      levels: [
        level('c4', 'Excelente', 4, 'Completo y con ejemplos propios.'),
        level('c2', 'Suficiente', 2, 'Responde, pero faltan ideas.'),
        level('c0', 'Insuficiente', 0, 'No responde a lo que se pide.'),
      ],
    },
    {
      id: 'organizacion',
      title: 'Organización',
      description: 'Párrafos y conectores.',
      levels: [
        level('o3', 'Excelente', 3, 'Ideas ordenadas y bien enlazadas.'),
        level('o1', 'Suficiente', 1, 'Se entiende con dificultad.'),
      ],
    },
    {
      id: 'ortografia',
      title: 'Ortografía',
      description: '',
      levels: [level('r2', 'Sin faltas', 2, ''), level('r1', 'Hasta cinco faltas', 1, '')],
    },
    {
      id: 'puntualidad',
      title: 'Puntualidad',
      description: 'Entrega dentro del plazo.',
      levels: [level('p1', 'A tiempo', 1, ''), level('p0', 'Con retraso', 0, '')],
    },
  ],
};

function students(random: Random, courseId: string, count: number): Student[] {
  return Array.from({ length: count }, (_, i) => {
    const familyName = `${random.pick(SURNAMES)} ${random.pick(SURNAMES)}`;
    return { id: `${courseId}-a${i + 1}`, fullName: `${random.pick(GIVEN_NAMES)} ${familyName}`, familyName };
  });
}

const day = (month: number, date: number, hour = 8) => new Date(Date.UTC(2026, month - 1, date, hour));

function tasks(course: Course): { work: CourseWork; rubric: Rubric | null }[] {
  const base = (n: number, title: string, rest: Partial<CourseWork>): CourseWork => ({
    id: `${course.id}-t${n}`,
    title,
    description: '',
    kind: 'assignment',
    link: `${course.link}/a/${course.id}-t${n}/details`,
    createdAt: day(10, n),
    dueAt: null,
    maxPoints: 10,
    materials: [],
    folderLink: FOLDER,
    ...rest,
  });
  return [
    {
      work: base(1, 'Comentario de texto', {
        description: 'Lee el texto y escribe un comentario de una página.\nCuida la ortografía.',
        dueAt: day(10, 16, 21),
        materials: [file('Plantilla del comentario')],
      }),
      rubric: RUBRIC,
    },
    {
      work: base(2, '¿Qué es un sustantivo?', {
        kind: 'shortAnswer',
        dueAt: day(10, 9, 21),
        maxPoints: null,
        folderLink: null,
      }),
      rubric: null,
    },
    {
      work: base(3, 'Mural sobre la prensa', {
        materials: [{ kind: 'link', title: 'Ejemplos de murales', link: 'https://www.example.com/murales' }],
      }),
      rubric: null,
    },
    // En clase, sin adjuntos: se corrige a mano. La más antigua, para no ser la primera. Vale 20 y su rúbrica, 10.
    { work: base(4, 'Exposición oral', { createdAt: day(9, 30), folderLink: null, maxPoints: 20 }), rubric: RUBRIC },
  ];
}

function emptySubmission(student: Student, { work }: ReturnType<typeof tasks>[number]): Submission {
  return {
    id: `${work.id}-${student.id}`,
    studentId: student.id,
    status: 'missing',
    late: false,
    reclaimed: false,
    turnedInAt: null,
    draftGrade: null,
    draftedAt: null,
    assignedGrade: null,
    link: work.link?.replace(/details$/, `submissions/by-status/and-sort-last-name/student/${student.id}`) ?? null,
    attachments: [],
    answer: null,
    rubricGrades: [],
  };
}

function submissionFor(random: Random, student: Student, task: ReturnType<typeof tasks>[number]) {
  const { work, rubric } = task;
  const submission = emptySubmission(student, task);
  submission.status = random.chance(0.25) ? 'missing' : random.chance(0.7) ? 'turnedIn' : 'returned';
  if (submission.status === 'missing') {
    // Como Classroom: quien abrió la plantilla ya tiene su copia adjunta, aunque no la entregue.
    if (rubric) submission.attachments = [file(`${student.fullName} - Plantilla del comentario`)];
    return submission;
  }
  submission.late = work.dueAt !== null && random.chance(0.2);
  const hours = submission.late ? 51 : -20;
  submission.turnedInAt = new Date((work.dueAt ?? day(10, 20)).getTime() + hours * 3_600_000);
  if (work.kind === 'shortAnswer') submission.answer = 'Una palabra que nombra personas, animales o cosas.';
  // Como Classroom: la copia de la plantilla lleva el nombre del alumno.
  else if (rubric) submission.attachments = [file(`${student.fullName} - Plantilla del comentario`)];
  else submission.attachments = [file(random.pick(['IMG_2041.jpg', 'mural.pdf', 'trabajo final.docx']))];

  const graded = submission.status === 'returned' || random.chance(0.3);
  if (graded && rubric) {
    submission.rubricGrades = rubric.criteria.map((c) => {
      const chosen = random.pick(c.levels);
      return { criterionId: c.id, levelId: chosen.id, points: chosen.points };
    });
  }
  if (graded && work.maxPoints !== null) {
    const grade = rubric
      ? submission.rubricGrades.reduce((sum, g) => sum + (g.points ?? 0), 0)
      : random.int(3, work.maxPoints);
    submission.draftGrade = grade;
    if (submission.status === 'returned') submission.assignedGrade = grade;
  }
  return submission;
}

/** Unos marcan la tarea como hecha y otros no, sin nada adjunto. Los primeros ya tienen nota en borrador. */
function withoutFiles(roster: Student[], task: ReturnType<typeof tasks>[number]): Submission[] {
  return roster.map((student, i) => ({
    ...emptySubmission(student, task),
    status: i % 3 === 0 ? 'turnedIn' : 'missing',
    turnedInAt: i % 3 === 0 ? day(10, 1) : null,
    draftGrade: i % 3 === 0 ? 14 : null,
  }));
}

/** Clases inventadas y reproducibles: tres por docente, con alumnado, tareas, entregas y una rúbrica. */
export function generateCourses({
  seed,
  teachers,
}: {
  seed: number;
  teachers: readonly FixtureTeacher[];
}): FixtureCourse[] {
  const random = createRandom(seed);
  return teachers.flatMap((teacher) =>
    COURSES.map(({ name, section }, index) => {
      const id = `${teacher.id}-c${index + 1}`;
      // La última clase, sin tareas ni carpeta: también hay que verla bien.
      const last = index === COURSES.length - 1;
      const link = `https://classroom.google.com/c/${id}`;
      const course: Course = { id, name, section, link, folderLink: last ? null : FOLDER };
      const roster = students(random, id, random.int(12, 26));
      const work = (last ? [] : tasks(course)).map((task, n) => {
        const submissions = n === 3 ? withoutFiles(roster, task) : roster.map((s) => submissionFor(random, s, task));
        // Alguien la entregó y después anuló la entrega.
        const regretful = n === 0 && submissions.find((s) => s.status === 'missing');
        if (regretful) regretful.reclaimed = true;
        const files = submissions.flatMap(({ attachments }, i) =>
          attachments.map((attachment) => {
            const id = `${task.work.id}-f${i + 1}`;
            attachment.fileId = id;
            const classmate = roster[(i + 1) % roster.length] as Student;
            return { id, ...fileContent(attachment.title, roster[i] as Student, classmate) };
          }),
        );
        return { ...task, submissions, files };
      });
      return { teacherId: teacher.id, course, students: roster, work };
    }),
  );
}
