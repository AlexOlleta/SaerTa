import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { assignCodes, downloadTask } from '#lib/server/downloads/download.ts';
import { reviewAllNotes } from '#lib/server/downloads/notes.testing.ts';
import { preparePrompt, saveReply } from './assistant';
import { loadHandoverPage } from './handover';
import type { CorrectionDeps } from './load';
import { loadReview, validateWork } from './review';
import { loadCorrectionPage } from './task';

// Corregir a quien no tiene nada que descargar (docs/specs/fase-3.md, "A mano").
const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const NOW = new Date('2026-10-20T08:00:00Z');
const accessTokenSubject = (token: string) => token;
const input = {
  levels: { contenido: 'c4', organizacion: 'o3', ortografia: 'r1', puntualidad: 'p0' },
  points: {},
  grade: '',
  comment: 'Bien',
};
let root: string;
let course: FixtureCourse;
let deps: CorrectionDeps;

const task = (n: number) => course.work[n] as FixtureCourse['work'][number];
const request = (n: number) => {
  const owner = course.teacherId;
  return { accessToken: owner, owner, courseId: course.course.id, workId: task(n).work.id };
};
const page = (n: number) => loadCorrectionPage(deps, request(n));
const randomInt = () => 0;
function connect() {
  const classroom = createFakeClassroom({
    courses: [{ ...course, teacherSubject: course.teacherId }],
    accessTokenSubject,
  });
  deps = {
    classroom,
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    now: () => NOW,
  };
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
  connect();
});
afterEach(() => rm(root, { recursive: true, force: true }));

it('without any download, everyone can be graded and handed over', async () => {
  expect(await page(3)).toMatchObject({ works: [], byHand: [], notDownloaded: 0 });
  await assignCodes({ ...deps, randomInt }, request(3));
  const { works, byHand } = await page(3);
  expect(works).toEqual([]);
  const roster = [...course.students].sort(
    (a, b) => a.familyName.localeCompare(b.familyName, 'es') || a.fullName.localeCompare(b.fullName, 'es'),
  );
  expect(byHand.map((w) => w.name)).toEqual(roster.map((s) => s.fullName));
  // Sin fecha de entrega, como en la página de la tarea: asignada.
  expect(byHand.some((w) => w.punctuality.status === 'missing')).toBe(false);
  const missing = byHand.find((w) => w.punctuality.status === 'assigned');
  const code = missing?.code ?? '';
  expect(await loadReview(deps, request(3), code)).toMatchObject({ byHand: true, files: [], name: missing?.name });
  expect(await validateWork(deps, request(3), code, input)).toMatchObject({ ok: true });
  const handover = await loadHandoverPage(deps, request(3));
  expect(handover).toMatchObject({ works: [{ code, grade: 16 }], byHand: [], notValidated: 0 });
  expect(handover.extension).toMatchObject([{ name: missing?.name, grade: 16 }]);
});

it('the AI gets none of them, nor can it propose for them', async () => {
  await assignCodes({ ...deps, randomInt }, request(3));
  const code = (await page(3)).byHand[0]?.code ?? '';
  expect(await preparePrompt(deps, request(3), [code])).toEqual({ ok: false, reason: 'none' });
  const reply = JSON.stringify({ trabajos: [{ codigo: code, criterios: [], comentario: 'x' }] });
  expect(await saveReply(deps, request(3), reply)).toEqual({ ok: false, reason: 'empty' });
});

it('with a download, both lists stay apart and only one carries names', async () => {
  const files = new Map(task(0).files.map((f) => [f.id, { ...f, ownerSubject: course.teacherId }]));
  const drive = createFakeDrive({ files, accessTokenSubject });
  await downloadTask({ ...deps, drive, randomInt }, { ...request(0), includeReturned: true });
  await reviewAllNotes(deps.store, request(0));
  const { works, byHand } = await page(0);
  const missing = task(0).submissions.filter((s) => s.status === 'missing').length;
  expect(byHand).toHaveLength(missing);
  // Con la fecha pasada, sin entregar.
  expect(byHand.every((w) => w.punctuality.status === 'missing')).toBe(true);
  expect(works).toHaveLength(task(0).submissions.length - missing);
  // Lo adjunto sin entregar se puede abrir, pero ni se descarga ni sale en la otra lista.
  for (const { originals, name } of byHand)
    expect(originals).toMatchObject([{ title: `${name} - Plantilla del comentario`, link: expect.any(String) }]);
  expect(works.some((w) => 'originals' in w || 'answer' in w)).toBe(false);
  const { files: none, originals } = (await loadReview(deps, request(0), byHand[0]?.code ?? '')) ?? {};
  expect([none?.length, originals?.length]).toEqual([0, 1]);
  for (const { fullName } of course.students) expect(JSON.stringify(works)).not.toContain(fullName);
  let next: string | null = works[0]?.code ?? null;
  for (const _ of works)
    next = ((await validateWork(deps, request(0), next ?? '', input)) as { next: string | null }).next;
  expect(next).toBeNull();
  expect((await loadReview(deps, request(0), works.at(-1)?.code ?? ''))?.next).toBeNull();
});

it('what was graded stays, with a warning, if a work arrives later', async () => {
  await assignCodes({ ...deps, randomInt }, request(3));
  const { code = '', name } = (await page(3)).byHand[0] ?? {};
  await validateWork(deps, request(3), code, input);
  const student = course.students.find((s) => s.fullName === name);
  const late = task(3).submissions.find((s) => s.studentId === student?.id);
  Object.assign(late ?? {}, {
    status: 'turnedIn',
    turnedInAt: new Date(NOW.getTime() + 1),
    attachments: task(0).submissions.find((s) => s.attachments.length > 0)?.attachments,
  });
  connect();
  const after = await page(3);
  expect(after.notDownloaded).toBe(1);
  expect(after.byHand.find((w) => w.code === code)).toMatchObject({ state: 'validated', resubmitted: true });
});

it('converts the sum of the rubric to the points of the task', async () => {
  await assignCodes({ ...deps, randomInt }, request(3));
  const code = (await page(3)).byHand[0]?.code ?? '';
  const validated = async (change: object) => {
    await validateWork(deps, request(3), code, { ...input, ...change });
    return (await loadReview(deps, request(3), code))?.validation;
  };
  // 8 de 10 en la rúbrica y la tarea vale 20; los puntos de cada criterio no cambian.
  const validation = await validated({});
  expect(validation).toMatchObject({ grade: 16, manualGrade: false });
  expect(validation?.levels.map((l) => l.points)).toEqual([4, 3, 1, 0]);
  expect(await validated({ grade: '15,5' })).toMatchObject({ grade: 15.5, manualGrade: true });
});

it('a comment alone can be validated and has nothing to fill in; half a rubric cannot', async () => {
  await assignCodes({ ...deps, randomInt }, request(3));
  const code = (await page(3)).byHand[0]?.code ?? '';
  const validate = (change: object) =>
    validateWork(deps, request(3), code, { ...input, levels: {}, comment: 'No consta tu entrega.', ...change });
  expect(await validate({ levels: { contenido: 'c4' } })).toEqual({ ok: false, reason: 'levels' });
  expect(await validate({ points: { contenido: '0' } })).toEqual({ ok: false, reason: 'levels' });
  expect(await validate({ comment: ' ' })).toEqual({ ok: false, reason: 'levels' });
  expect(await validate({})).toMatchObject({ ok: true });
  expect(await loadHandoverPage(deps, request(3))).toMatchObject({
    works: [{ code, grade: null, criteria: [], comment: 'No consta tu entrega.' }],
    extension: [],
    byHand: [],
  });
});
