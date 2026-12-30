import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom } from '@saerta/integrations';
import { assignCodes } from '#lib/server/downloads/download.ts';
import { loadHandoverPage } from './handover';
import type { CorrectionDeps } from './load';
import { validateWork } from './review';
import { loadCorrectionPage } from './task';

const input = { levels: {}, points: {}, grade: '', comment: '' };

/** La tarea sin adjuntos (20 puntos, rúbrica de 10), sin entregas ni notas, lista para corregir a mano. */
export async function setUpHandTask() {
  let now = new Date('2026-10-20T08:00:00Z');
  const root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
  const course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
  const work = course.work[3] as FixtureCourse['work'][number];
  for (const s of work.submissions)
    Object.assign(s, { status: 'missing', turnedInAt: null, draftGrade: null, assignedGrade: null, rubricGrades: [] });
  const owner = course.teacherId;
  const request = { accessToken: owner, owner, courseId: course.course.id, workId: work.work.id };
  const deps: CorrectionDeps = {
    classroom: createFakeClassroom({
      courses: [{ ...course, teacherSubject: owner }],
      accessTokenSubject: (token) => token,
    }),
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    now: () => now,
  };
  await assignCodes({ ...deps, randomInt: () => 0 }, request);
  const codes = (await loadCorrectionPage(deps, request)).byHand.map((w) => w.code);
  return {
    root,
    course,
    work,
    deps,
    request,
    codes,
    now: () => now,
    later: (ms = 60_000) => {
      now = new Date(now.getTime() + ms);
    },
    validate: (code: string, change: object) => validateWork(deps, request, code, { ...input, ...change }),
    chosen: async (...some: string[]) =>
      (await loadHandoverPage(deps, request)).works
        .filter((w) => some.includes(w.code))
        .map(({ code, version }) => ({ code, version })),
  };
}
export type HandTask = Awaited<ReturnType<typeof setUpHandTask>>;
