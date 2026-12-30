import { describe, expect, it } from 'vitest';
import { CLASSROOM_SCOPES } from './classroom';
import { createFakeClassroom, type FakeCourse } from './fake-classroom';

const course = (id: string, teacherSubject: string): FakeCourse => ({
  course: { id, name: id, section: '', link: 'https://classroom.google.com/c/x', folderLink: null },
  teacherSubject,
  students: [],
  work: [],
});
const classroom = createFakeClassroom({
  courses: [course('a', 'ana'), course('b', 'leo')],
  accessTokenSubject: (token, scope) => {
    if (token === 'parcial') return scope === CLASSROOM_SCOPES[0] ? 'ana' : null;
    return token === 'de-ana' ? 'ana' : null;
  },
});

describe('createFakeClassroom', () => {
  it('no puedo ver lo de otro: another teacher course is not found, like an unknown one', async () => {
    expect((await classroom.listCourses('de-ana')).map((c) => c.id)).toEqual(['a']);
    for (const id of ['b', 'zzz']) {
      await expect(classroom.getCourse('de-ana', id)).rejects.toMatchObject({ code: 'not_found' });
      await expect(classroom.listStudents('de-ana', id)).rejects.toMatchObject({ code: 'not_found' });
    }
    await expect(classroom.listSubmissions('de-ana', 'a', 'zzz')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('rejects an unknown token or one without every permission', async () => {
    for (const token of ['otro', 'parcial']) {
      await expect(classroom.listCourses(token)).rejects.toMatchObject({ code: 'unauthorized' });
    }
  });
});
