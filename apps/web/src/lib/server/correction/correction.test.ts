import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { ClassroomError, createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadTask } from '#lib/server/downloads/download.ts';
import { reviewAllNotes } from '#lib/server/downloads/notes.testing.ts';
import { MAX_PROMPT, preparePrompt, saveReply } from './assistant';
import type { CorrectionDeps } from './load';
import { loadReview, reopenWork, validateWork } from './review';
import { clearCorrections, loadCorrectionPage } from './task';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const NOW = new Date('2026-10-20T08:00:00Z');
// En estos tests, el token es la propia cuenta.
const accessTokenSubject = (token: string) => token;
let root: string;
let courses: FixtureCourse[];
let deps: CorrectionDeps;

const course = () => courses[0] as FixtureCourse;
const task = (n: number) => course().work[n] as FixtureCourse['work'][number];
const request = (n = 0) => ({
  accessToken: course().teacherId,
  owner: course().teacherId,
  courseId: course().course.id,
  workId: task(n).work.id,
});
const LEVELS = { contenido: 'c4', organizacion: 'o3', ortografia: 'r1', puntualidad: 'p0' };
const input = (rest: object = {}) => ({ levels: LEVELS, points: {}, grade: '', comment: 'Bien', ...rest });

async function start(): Promise<void> {
  const classroom = createFakeClassroom({
    courses: courses.map((c) => ({ ...c, teacherSubject: c.teacherId })),
    accessTokenSubject,
  });
  deps = {
    classroom,
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    now: () => NOW,
  };
}
async function download(n = 0): Promise<string[]> {
  const owned = courses.flatMap((c) =>
    c.work.flatMap((w) => w.files.map((f) => ({ ...f, ownerSubject: c.teacherId }))),
  );
  const drive = createFakeDrive({ files: new Map(owned.map((f) => [f.id, f])), accessTokenSubject });
  let next = 0;
  const randomInt = (max: number) => next++ % max;
  await downloadTask({ ...deps, drive, randomInt }, { ...request(n), includeReturned: true });
  await reviewAllNotes(deps.store, request(n));
  return (await loadCorrectionPage(deps, request(n))).works.map((w) => w.code);
}
const reply = (code: string, rest: object = {}) => ({
  codigo: code,
  criterios: Object.entries(LEVELS).map(([criterio, nivel]) => ({ criterio, nivel, motivo: 'porque sí' })),
  comentario: 'Buen trabajo',
  ...rest,
});
const paste = (...works: object[]) => saveReply(deps, request(), JSON.stringify({ trabajos: works }));

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  courses = generateCourses({ seed: 2026, teachers });
  await start();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe('preparePrompt', () => {
  it('carries punctuality and no name of the class', async () => {
    const [student] = course().students;
    task(0).work.description = `Grupo 1: ${student?.fullName}.`;
    await start();
    const codes = await download();
    const result = await preparePrompt(deps, request(), codes);
    if (!result.ok) throw new Error(result.reason);
    for (const code of codes) expect(result.prompt).toContain(`<trabajo codigo="${code}">`);
    expect(result.prompt).toContain('Entrega: a tiempo.');
    expect(result.prompt).toContain('Entrega: con 2 días y 3 h de retraso.');
    expect(result.prompt).toContain('Criterio "puntualidad"');
    for (const { fullName, familyName } of course().students) {
      expect(result.prompt).not.toContain(fullName);
      expect(result.prompt).not.toContain(familyName);
    }
  });

  it('names photos and scans, and asks for no grade without a rubric', async () => {
    const codes = await download(2);
    const result = await preparePrompt(deps, request(2), codes);
    if (!result.ok) throw new Error(result.reason);
    expect(result.attachments.some((name) => name.endsWith('.jpg'))).toBe(true);
    expect(result.prompt).toContain(result.attachments[0]);
    expect(result.prompt).toContain('no propongas ninguna nota');
  });

  it('says why it cannot', async () => {
    const [first = ''] = await download();
    const why = async (codes: string[]) => preparePrompt(deps, request(), codes);
    expect(await why([])).toEqual({ ok: false, reason: 'none' });
    expect(await why(['T01-A99'])).toEqual({ ok: false, reason: 'none' });
    await deps.store.write(1, `${first}.md`, 'a'.repeat(MAX_PROMPT));
    expect(await why([first])).toEqual({ ok: false, reason: 'long' });
    await deps.store.remove(1, [`${first}.md`]);
    expect(await why([first])).toEqual({ ok: false, reason: 'file' });
    const getRubric = () => Promise.reject(new ClassroomError('forbidden', 403));
    deps = { ...deps, classroom: { ...deps.classroom, getRubric } };
    expect(await why([first])).toEqual({ ok: false, reason: 'rubric' });
    expect(await paste(reply(first))).toEqual({ ok: false, reason: 'rubric' });
    expect(await validateWork(deps, request(), first, input())).toEqual({ ok: false, reason: 'rubric' });
  });
});

describe('saveReply', () => {
  it('saves only proposals for works of this task', async () => {
    const [first = '', second = ''] = await download();
    const result = await paste(reply(first), reply(second, { criterios: [] }), reply('T09-A01'));
    expect(result).toEqual({ ok: true, saved: 2, incomplete: [second], skipped: [], discarded: 1 });
    const { works } = await loadCorrectionPage(deps, request());
    expect(works.filter((w) => w.state === 'proposed').map((w) => w.code)).toEqual([first, second]);
    expect(await saveReply(deps, request(), 'hola')).toEqual({ ok: false, reason: 'json' });
  });

  it('never changes what is validated', async () => {
    const [first = ''] = await download();
    await validateWork(deps, request(), first, input());
    expect(await paste(reply(first))).toMatchObject({ ok: true, saved: 0, skipped: [first] });
    const review = await loadReview(deps, request(), first);
    expect(review).toMatchObject({ proposal: null, validation: { comment: 'Bien' } });
    expect(await preparePrompt(deps, request(), [first])).toEqual({ ok: false, reason: 'none' });
  });

  it('keeps no name on disk', async () => {
    const [first = ''] = await download();
    await paste(reply(first));
    const saved = await readFile(join(root, '_no-compartir', 'correcciones', 'T01.json'), 'utf8');
    for (const { fullName, familyName } of course().students) {
      expect(saved).not.toContain(fullName);
      expect(saved).not.toContain(familyName);
    }
  });
});

describe('validateWork', () => {
  it('adds up the rubric, keeps the proposal and goes to the next one', async () => {
    const codes = await download();
    const [first = '', second = ''] = codes;
    await paste(reply(first));
    expect(await validateWork(deps, request(), second, input())).toEqual({ ok: true, next: codes[2] });
    expect(await validateWork(deps, request(), first, input())).toEqual({ ok: true, next: codes[2] });
    const review = await loadReview(deps, request(), first);
    expect(review?.validation).toMatchObject({ grade: 8, manualGrade: false, comment: 'Bien' });
    expect(review?.validation?.levels).toContainEqual({
      criterionId: 'puntualidad',
      levelId: 'p0',
      points: 0,
      manualPoints: false,
    });
    expect(review?.proposal?.comment).toBe('Buen trabajo');
    let last = null;
    for (const code of codes.slice(2)) last = await validateWork(deps, request(), code, input());
    expect(last).toEqual({ ok: true, next: null });
  });

  it('takes exact points in a criterion, with or without a level', async () => {
    const [first = ''] = await download();
    const { contenido: _, ...levels } = LEVELS;
    const points = { contenido: '1,5', organizacion: '2.25', ortografia: '' };
    expect(await validateWork(deps, request(), first, input({ levels, points }))).toMatchObject({ ok: true });
    const validation = (await loadReview(deps, request(), first))?.validation;
    expect(validation).toMatchObject({ grade: 4.75, manualGrade: false });
    const byId = Object.fromEntries(validation?.levels.map((l) => [l.criterionId, l]) ?? []);
    expect(byId['contenido']).toMatchObject({ levelId: null, points: 1.5, manualPoints: true });
    expect(byId['organizacion']).toMatchObject({ levelId: 'o3', points: 2.25, manualPoints: true });
  });

  it('the teacher can write another grade', async () => {
    const [first = ''] = await download();
    await validateWork(deps, request(), first, input({ levels: {}, grade: ' 7,5 ' }));
    expect((await loadReview(deps, request(), first))?.validation).toMatchObject({ grade: 7.5, manualGrade: true });
  });

  it.each([
    [{ levels: { ...LEVELS, contenido: 'o3' } }, 'level'],
    [{ levels: { ...LEVELS, otro: 'c4' } }, 'level'],
    [{ levels: { contenido: 'c4' } }, 'levels'],
    [{ points: { contenido: '4,5' } }, 'points'],
    [{ points: { contenido: 'mucho' } }, 'points'],
    [{ points: { otro: '1' } }, 'level'],
    [{ grade: '75' }, 'grade'],
    [{ grade: '-1' }, 'grade'],
    [{ grade: 'diez' }, 'grade'],
    [{ comment: 'a'.repeat(5001) }, 'comment'],
    [{ comment: 'Bien, t01-a07' }, 'code'],
  ])('rejects %o', async (change, reason) => {
    const [first = ''] = await download();
    expect(await validateWork(deps, request(), first, input(change))).toEqual({ ok: false, reason });
    expect((await loadReview(deps, request(), first))?.validation).toBeNull();
  });

  it('without a rubric the grade is only what the teacher writes', async () => {
    const [first = ''] = await download(2);
    const free = input({ levels: {} });
    await validateWork(deps, request(2), first, free);
    expect((await loadReview(deps, request(2), first))?.validation?.grade).toBeNull();
    await validateWork(deps, request(2), first, { ...free, grade: '6' });
    expect((await loadReview(deps, request(2), first))?.validation?.grade).toBe(6);
  });

  it('a task without grade gets none', async () => {
    task(0).work.maxPoints = null;
    await start();
    const [first = ''] = await download();
    expect(await validateWork(deps, request(), first, input({ grade: '5' }))).toEqual({ ok: false, reason: 'grade' });
    expect(await validateWork(deps, request(), first, input())).toMatchObject({ ok: true });
    expect((await loadReview(deps, request(), first))?.validation?.grade).toBeNull();
  });

  it('can be reopened, and everything cleared', async () => {
    const [first = '', second = ''] = await download();
    await paste(reply(first));
    await validateWork(deps, request(), first, input());
    expect(await reopenWork(deps, request(), first)).toBe(true);
    expect(await loadReview(deps, request(), first)).toMatchObject({ validation: null, proposal: { warning: '' } });
    await validateWork(deps, request(), second, input());
    await clearCorrections(deps, request());
    const page = await loadCorrectionPage(deps, request());
    expect(page.hasCorrections).toBe(false);
    expect(page.works.every((w) => w.state === 'pending')).toBe(true);
  });
});

describe('loadCorrectionPage', () => {
  it('suggests a few works', async () => {
    await download();
    const { works } = await loadCorrectionPage(deps, request());
    expect(works.filter((w) => w.selected)).toHaveLength(5);
  });

  it('warns about works turned in after the download, and those not downloaded', async () => {
    const [first = ''] = await download();
    expect((await loadCorrectionPage(deps, request())).works.some((w) => w.resubmitted)).toBe(false);
    const name = (await loadReview(deps, request(), first))?.name;
    const student = course().students.find((s) => s.fullName === name);
    const again = task(0).submissions.find((s) => s.studentId === student?.id);
    const missing = task(0).submissions.find((s) => s.status === 'missing');
    if (!again || !missing) throw new Error('sin entregas');
    again.turnedInAt = new Date(NOW.getTime() + 1);
    missing.status = 'turnedIn';
    missing.attachments = again.attachments;
    await start();
    const page = await loadCorrectionPage(deps, request());
    expect(page.works.filter((w) => w.resubmitted).map((w) => w.code)).toEqual([first]);
    expect(page.notDownloaded).toBe(1);
  });
});

describe('no puedo ver lo de otro', () => {
  it('another teacher neither sees nor changes anything', async () => {
    const [first = ''] = await download();
    const other = teachers[1]?.id ?? '';
    const stranger = { ...request(), accessToken: other, owner: other };
    const attempts = [
      () => loadCorrectionPage(deps, stranger),
      () => preparePrompt(deps, stranger, [first]),
      () => saveReply(deps, stranger, JSON.stringify([reply(first)])),
      () => loadReview(deps, stranger, first),
      () => validateWork(deps, stranger, first, input()),
      () => reopenWork(deps, stranger, first),
      () => clearCorrections(deps, stranger),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toMatchObject({ code: 'not_found' });
  });

  it('a colleague of the same class has their own', async () => {
    const [first = ''] = await download();
    await validateWork(deps, request(), first, input());
    const colleague = { ...request(), owner: 'otra-cuenta' };
    expect((await loadCorrectionPage(deps, colleague)).works).toEqual([]);
    expect(await loadReview(deps, colleague, first)).toBeNull();
    expect(await validateWork(deps, colleague, first, input())).toBeNull();
    expect(await reopenWork(deps, colleague, first)).toBe(false);
    expect(await saveReply(deps, colleague, JSON.stringify([reply(first)]))).toEqual({ ok: false, reason: 'empty' });
    await clearCorrections(deps, colleague);
    expect((await loadReview(deps, request(), first))?.validation).not.toBeNull();
  });
});
