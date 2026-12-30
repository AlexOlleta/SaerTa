import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CLASSROOM_API, createClassroomClient, MAX_ITEMS } from './classroom-client';

// Respuestas inventadas de la API de Classroom.
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const client = createClassroomClient();
const LINK = 'https://classroom.google.com/c/x';
const course = (id: string, name: string, section?: string) => ({ id, name, section, alternateLink: LINK });

/** Responde en `path` y anota lo pedido. */
function serve(path: string, respond: (url: URL) => object | Response) {
  const seen: Request[] = [];
  server.use(
    http.get(CLASSROOM_API + path, ({ request }) => {
      seen.push(request);
      const body = respond(new URL(request.url));
      return body instanceof Response ? body : HttpResponse.json(body);
    }),
  );
  return seen;
}
const status = (code: number) => () => HttpResponse.json({ error: { message: 'dato privado' } }, { status: code });

describe('listCourses', () => {
  it('asks for my active courses with my token and sorts them', async () => {
    const seen = serve('/courses', () => ({
      courses: [course('3', 'Tecnología 10'), course('2', 'Tecnología 2', 'B'), course('1', 'Tecnología 2', 'A')],
    }));
    const courses = await client.listCourses('acceso');
    expect(courses.map((c) => c.id)).toEqual(['1', '2', '3']);
    expect(courses[2]).toEqual({ id: '3', name: 'Tecnología 10', section: '', link: LINK, folderLink: null });
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer acceso');
    const { searchParams } = new URL(seen[0]?.url ?? '');
    expect(searchParams.get('teacherId')).toBe('me');
    expect(searchParams.get('courseStates')).toBe('ACTIVE');
  });

  it('follows every page; an empty answer is an empty list', async () => {
    serve('/courses', (url) =>
      url.searchParams.get('pageToken') === 'p2'
        ? { courses: [course('2', 'B')] }
        : { courses: [course('1', 'A')], nextPageToken: 'p2' },
    );
    expect(await client.listCourses('t')).toHaveLength(2);
    serve('/courses', () => ({}));
    expect(await client.listCourses('t')).toEqual([]);
  });

  it('fails instead of returning half a list when there are too many', async () => {
    const many = Array.from({ length: MAX_ITEMS / 2 }, (_, i) => course(String(i), 'A'));
    serve('/courses', () => ({ courses: many, nextPageToken: 'otra' }));
    await expect(client.listCourses('t')).rejects.toMatchObject({ code: 'too_many' });
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [500, 'classroom_failed'],
  ])('turns HTTP %i into %s without the body of the answer', async (code, expected) => {
    serve('/courses', status(code));
    const error = await client.listCourses('t').catch((e: unknown) => e);
    expect(error).toMatchObject({ code: expected, status: code });
    expect(String(error)).not.toContain('privado');
  });

  it('reports a network failure and malformed answers', async () => {
    serve('/courses', () => HttpResponse.error());
    await expect(client.listCourses('t')).rejects.toMatchObject({ code: 'classroom_failed' });
    for (const body of [
      [],
      { courses: 'x' },
      { courses: [{ ...course('1', 'A'), alternateLink: 'https://x.test' }] },
    ]) {
      serve('/courses', () => body);
      await expect(client.listCourses('t')).rejects.toMatchObject({ code: 'invalid_response' });
    }
    serve('/courses', () => new HttpResponse('no es json'));
    await expect(client.listCourses('t')).rejects.toMatchObject({ code: 'invalid_response' });
  });
});

describe('getCourse', () => {
  it('returns a course I teach', async () => {
    serve('/courses/c1', () => course('c1', 'Lengua'));
    serve('/courses/c1/teachers/me', () => ({ userId: '1' }));
    expect(await client.getCourse('t', 'c1')).toMatchObject({ id: 'c1', name: 'Lengua' });
  });

  it('gives its Drive folder, only if it is really in Drive', async () => {
    const folder = 'https://drive.google.com/drive/folders/x';
    serve('/courses/c1/teachers/me', () => ({ userId: '1' }));
    for (const [alternateLink, folderLink] of [
      [folder, folder],
      ['https://drive.google.com.x.test/a', null],
      [undefined, null],
    ]) {
      const seen = serve('/courses/c1', () => ({ ...course('c1', 'Lengua'), teacherFolder: { alternateLink } }));
      expect(await client.getCourse('t', 'c1')).toMatchObject({ id: 'c1', folderLink });
      expect(new URL(seen[0]?.url ?? '').searchParams.get('fields')).toContain('teacherFolder(alternateLink)');
    }
  });

  it('no puedo ver lo de otro: readable (as admin or student) but not taught by me is not found', async () => {
    serve('/courses/c1', () => course('c1', 'Ajena'));
    serve('/courses/c1/teachers/me', status(404));
    await expect(client.getCourse('t', 'c1')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('never sends a malformed id to Google', async () => {
    for (const id of ['../courses', 'a/b', '', 'a?b']) {
      await expect(client.getCourse('t', id)).rejects.toMatchObject({ code: 'not_found' });
    }
  });
});

it('listStudents gives id and name, nothing else', async () => {
  serve('/courses/c1/students', () => ({
    students: [
      { userId: '7', profile: { emailAddress: 'x@centro.test', name: { fullName: 'Ana Gil', familyName: 'Gil' } } },
      { userId: '8', profile: { name: { fullName: 'Leo' } } },
    ],
  }));
  expect(await client.listStudents('t', 'c1')).toEqual([
    { id: '7', fullName: 'Ana Gil', familyName: 'Gil' },
    { id: '8', fullName: 'Leo', familyName: '' },
  ]);
});

describe('course work', () => {
  it('reads an assignment with materials, folder and due date in UTC', async () => {
    serve('/courses/c1/courseWork/w1', () => ({
      id: 'w1',
      title: 'Comentario',
      description: 'Lee y comenta.',
      workType: 'ASSIGNMENT',
      alternateLink: LINK,
      creationTime: '2026-10-01T08:00:00.123Z',
      dueDate: { year: 2026, month: 10, day: 9 },
      dueTime: { hours: 21 },
      maxPoints: 10,
      materials: [
        { driveFile: { driveFile: { id: 'd', title: 'Guion', alternateLink: 'https://docs.google.com/d' } } },
        { youtubeVideo: { title: 'Vídeo', alternateLink: 'https://youtu.be/x' } },
        { link: { url: 'javascript:alert(1)', title: 'Malo' } },
        { form: { formUrl: 'https://docs.google.com/forms/x', title: 'Test' } },
      ],
      assignment: { studentWorkFolder: { alternateLink: 'https://drive.google.com/drive/folders/x' } },
    }));
    expect(await client.getCourseWork('t', 'c1', 'w1')).toEqual({
      id: 'w1',
      title: 'Comentario',
      description: 'Lee y comenta.',
      kind: 'assignment',
      link: LINK,
      createdAt: new Date('2026-10-01T08:00:00.123Z'),
      dueAt: new Date('2026-10-09T21:00:00Z'),
      maxPoints: 10,
      materials: [
        { kind: 'drive', title: 'Guion', link: 'https://docs.google.com/d', fileId: 'd' },
        { kind: 'video', title: 'Vídeo', link: 'https://youtu.be/x' },
        { kind: 'link', title: 'Malo', link: null },
        { kind: 'form', title: 'Test', link: 'https://docs.google.com/forms/x' },
      ],
      folderLink: 'https://drive.google.com/drive/folders/x',
    });
  });

  it('reads questions, no due date, a due date without time and zero points as ungraded', async () => {
    serve('/courses/c1/courseWork', () => ({
      courseWork: [
        { id: 'w1', title: 'P', workType: 'SHORT_ANSWER_QUESTION', maxPoints: 0 },
        {
          id: 'w2',
          title: 'Q',
          workType: 'MULTIPLE_CHOICE_QUESTION',
          dueDate: { year: 2026, month: 1, day: 2 },
        },
      ],
    }));
    expect(await client.listCourseWork('t', 'c1')).toMatchObject([
      { kind: 'shortAnswer', dueAt: null, maxPoints: null, createdAt: null, link: null, folderLink: null },
      { kind: 'multipleChoice', dueAt: new Date('2026-01-02T23:59:00Z'), maxPoints: null },
    ]);
  });

  it('counts turned-in submissions per task in one request', async () => {
    const seen = serve('/courses/c1/courseWork/-/studentSubmissions', () => ({
      studentSubmissions: [{ courseWorkId: 'w1' }, { courseWorkId: 'w2' }, { courseWorkId: 'w1' }],
    }));
    expect([...(await client.countTurnedIn('t', 'c1'))]).toEqual([
      ['w1', 2],
      ['w2', 1],
    ]);
    expect(new URL(seen[0]?.url ?? '').searchParams.get('states')).toBe('TURNED_IN');
  });
});

describe('listSubmissions', () => {
  const path = '/courses/c1/courseWork/w1/studentSubmissions';
  const read = (...studentSubmissions: object[]) => {
    serve(path, () => ({ studentSubmissions }));
    return client.listSubmissions('t', 'c1', 'w1');
  };

  it('reads files, grades and the draft rubric before the returned one', async () => {
    const [submission] = await read({
      id: 'e1',
      userId: '7',
      state: 'TURNED_IN',
      late: true,
      submissionHistory: [
        { stateHistory: { state: 'TURNED_IN', stateTimestamp: '2026-10-11T08:00:00.123Z' } },
        { stateHistory: { state: 'TURNED_IN', stateTimestamp: '2026-10-10T08:00:00Z' } },
        { stateHistory: { state: 'RETURNED', stateTimestamp: '2026-10-12T08:00:00Z' } },
      ],
      draftGrade: 7.5,
      alternateLink: LINK,
      assignmentSubmission: {
        attachments: [
          { driveFile: { id: 'd', title: 'Ana - Guion', alternateLink: 'https://docs.google.com/d' } },
          { youTubeVideo: { title: 'V', alternateLink: 'https://youtu.be/x' } },
        ],
      },
      draftRubricGrades: { k1: { criterionId: 'k1', levelId: 'n1', points: 3 }, k2: { points: 0 } },
      assignedRubricGrades: { k1: { criterionId: 'k1', levelId: 'n2', points: 1 } },
    });
    expect(submission).toEqual({
      id: 'e1',
      studentId: '7',
      status: 'turnedIn',
      late: true,
      reclaimed: false,
      turnedInAt: new Date('2026-10-11T08:00:00.123Z'),
      draftGrade: 7.5,
      draftedAt: null,
      assignedGrade: null,
      link: LINK,
      attachments: [
        { kind: 'drive', title: 'Ana - Guion', link: 'https://docs.google.com/d', fileId: 'd' },
        { kind: 'video', title: 'V', link: 'https://youtu.be/x' },
      ],
      answer: null,
      rubricGrades: [
        { criterionId: 'k1', levelId: 'n1', points: 3 },
        { criterionId: 'k2', levelId: null, points: 0 },
      ],
    });
  });

  it('maps every state and rejects one it does not know', async () => {
    const states = ['NEW', 'CREATED', 'RECLAIMED_BY_STUDENT', 'TURNED_IN', 'RETURNED'];
    const list = await read(...states.map((state, i) => ({ id: `e${i}`, userId: '7', state })));
    expect(list.map((s) => s.status)).toEqual(['missing', 'missing', 'missing', 'turnedIn', 'returned']);
    expect(list.map((s) => s.reclaimed)).toEqual([false, false, true, false, false]);
    await expect(read({ id: 'e', userId: '7', state: 'OTRO' })).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('reads the answer of a question and the returned rubric', async () => {
    const [short, choice] = await read(
      { id: 'e1', userId: '7', state: 'RETURNED', shortAnswerSubmission: { answer: 'Porque sí' }, assignedGrade: 0 },
      {
        id: 'e2',
        userId: '8',
        state: 'RETURNED',
        multipleChoiceSubmission: { answer: 'B' },
        assignedRubricGrades: { k1: { levelId: 'n2', points: 1 } },
      },
    );
    expect(short).toMatchObject({ answer: 'Porque sí', assignedGrade: 0, attachments: [] });
    expect(choice).toMatchObject({ answer: 'B', rubricGrades: [{ criterionId: 'k1', levelId: 'n2', points: 1 }] });
  });
});
