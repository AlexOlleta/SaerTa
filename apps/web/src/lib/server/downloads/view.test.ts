import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadWorkView, MAX_SHOWN, readWorkFile } from './view';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const courses = generateCourses({ seed: 2026, teachers });
const classroom = createFakeClassroom({
  courses: courses.map((c) => ({ ...c, teacherSubject: c.teacherId })),
  // En estos tests, el token es la propia cuenta.
  accessTokenSubject: (token) => token,
});
const mine = courses[0] as FixtureCourse;
const task = mine.work[0] as FixtureCourse['work'][number];
const other = courses.find((c) => c.teacherId !== mine.teacherId) as FixtureCourse;
const request = {
  accessToken: mine.teacherId,
  owner: mine.teacherId,
  courseId: mine.course.id,
  workId: task.work.id,
};
let root: string;
let deps: { classroom: typeof classroom; store: FileDownloadStore; now: () => Date };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  const store = new FileDownloadStore(root);
  deps = { classroom, store, now: () => new Date('2026-10-20T08:00:00Z') };
  const saved = await store.findOrCreate(request);
  const files = [
    ['T01-A02.md'],
    ['T01-A05-1.txt', 'T01-A05-2.jpg', 'T01-A05-3.pdf', 'T01-A05-4.txt'],
    [],
    ['T01-A09.txt'],
  ];
  const codes = [2, 5, 7, 9];
  await store.save({
    ...saved,
    submissions: codes.map((code, i) => ({
      submissionId: task.submissions[i]?.id ?? '',
      code,
      files: files[i] ?? [],
      notes: i === 2 ? ['notFile'] : [],
      reviewed: [],
    })),
  });
  await store.write(1, 'T01-A02.md', '# Hola\n');
  await store.write(1, 'T01-A05-1.txt', '# tal cual\n');
  await store.write(1, 'T01-A05-2.jpg', new Uint8Array([1, 2]));
  await store.write(1, 'T01-A05-3.pdf', new Uint8Array([3]));
  await store.write(1, 'T01-A09.txt', 'a'.repeat(MAX_SHOWN + 1));
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('loadWorkView', () => {
  it('shows each file its way and who wrote it', async () => {
    const view = await loadWorkView(deps, request, 'T01-A05');
    expect(view?.files).toEqual([
      { name: 'T01-A05-1.txt', kind: 'text', text: '# tal cual\n', cut: false },
      { name: 'T01-A05-2.jpg', kind: 'image' },
      { name: 'T01-A05-3.pdf', kind: 'pdf' },
      { name: 'T01-A05-4.txt', kind: 'missing' },
    ]);
    const author = mine.students.find((s) => s.id === task.submissions[1]?.studentId);
    expect(view?.name).toBe(author?.fullName);
  });

  it('gives Markdown as blocks and goes through the works with files', async () => {
    const first = await loadWorkView(deps, request, 'T01-A02');
    expect(first).toMatchObject({ previous: null, next: 'T01-A05', files: [{ kind: 'document', cut: false }] });
    expect(first?.files[0]).toMatchObject({ blocks: [{ kind: 'heading', level: 1 }] });
    // El 07 no tiene ficheros: se salta.
    expect(await loadWorkView(deps, request, 'T01-A05')).toMatchObject({ previous: 'T01-A02', next: 'T01-A09' });
    expect(await loadWorkView(deps, request, 'T01-A09')).toMatchObject({ previous: 'T01-A05', next: null });
  });

  it('goes through those with notes only, if asked', async () => {
    const saved = await deps.store.find(request);
    if (!saved) throw new Error('sin descarga');
    const submissions = saved.submissions.map((s) => (s.code === 5 ? s : { ...s, notes: ['image' as const] }));
    await deps.store.save({ ...saved, submissions });
    const noted = (code: string) => loadWorkView(deps, request, code, true);
    const counts = { all: 3, noted: 2 };
    expect(await noted('T01-A02')).toMatchObject({
      onlyNotes: true,
      position: 1,
      total: 2,
      next: 'T01-A09',
      ...counts,
    });
    expect(await noted('T01-A09')).toMatchObject({ previous: 'T01-A02', next: null, nearestNoted: 'T01-A09' });
    // El 05 no tiene avisos: se pasa por todos.
    expect(await noted('T01-A05')).toMatchObject({ onlyNotes: false, total: 3, nearestNoted: 'T01-A09', ...counts });
    expect(await loadWorkView(deps, request, 'T01-A02')).toMatchObject({ onlyNotes: false, next: 'T01-A05' });
  });

  it('cuts a very long text and says so', async () => {
    const [file] = (await loadWorkView(deps, request, 'T01-A09'))?.files ?? [];
    expect(file).toMatchObject({ cut: true, text: 'a'.repeat(MAX_SHOWN) });
  });

  it('knows only the codes with files', async () => {
    for (const code of ['T01-A07', 'T01-A99', 'T02-A02', '../x']) {
      expect(await loadWorkView(deps, request, code)).toBeNull();
    }
  });

  it('no puedo ver lo de otro', async () => {
    const stranger = { ...request, accessToken: other.teacherId, owner: other.teacherId };
    await expect(loadWorkView(deps, stranger, 'T01-A02')).rejects.toMatchObject({ code: 'not_found' });
    await expect(readWorkFile(deps, stranger, 'T01-A05', 'T01-A05-2.jpg')).rejects.toMatchObject({ code: 'not_found' });
    // Otra cuenta que también da la clase no ve lo que descargó la primera.
    const colleague = { ...request, owner: other.teacherId };
    expect(await loadWorkView(deps, colleague, 'T01-A02')).toBeNull();
    expect(await readWorkFile(deps, colleague, 'T01-A05', 'T01-A05-2.jpg')).toBeNull();
  });
});

describe('readWorkFile', () => {
  it('gives photos and PDF of that work', async () => {
    const read = (code: string, name: string) => readWorkFile(deps, request, code, name);
    expect(await read('T01-A05', 'T01-A05-2.jpg')).toEqual({ type: 'image/jpeg', bytes: new Uint8Array([1, 2]) });
    expect((await read('T01-A05', 'T01-A05-3.pdf'))?.type).toBe('application/pdf');
    expect(await read('T01-A02', 'T01-A05-2.jpg')).toBeNull();
    expect(await read('T01-A05', 'T01-A05-1.txt')).toBeNull();
    expect(await read('T01-A05', 'T01-A05-9.jpg')).toBeNull();
    expect(await read('T01-A05', '../../_no-compartir/codigos.json')).toBeNull();
  });
});
