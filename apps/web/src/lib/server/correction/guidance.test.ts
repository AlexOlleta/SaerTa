import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type FixtureCourse, generateCourses, generateTeachers } from '@saerta/fixtures';
import { createFakeClassroom, createFakeDrive } from '@saerta/integrations';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { downloadTask } from '#lib/server/downloads/download.ts';
import { reviewAllNotes } from '#lib/server/downloads/notes.testing.ts';
import { MAX_GUIDANCE, preparePrompt } from './assistant';
import type { CorrectionDeps } from './load';
import { clearCorrections, loadCorrectionPage } from './task';

// Lo que el docente ve y añade antes de preparar el texto para la IA.
const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const course = generateCourses({ seed: 2026, teachers })[0] as FixtureCourse;
const owner = course.teacherId;
const request = {
  accessToken: owner,
  owner,
  courseId: course.course.id,
  workId: (course.work[0] as FixtureCourse['work'][number]).work.id,
};
const accessTokenSubject = (token: string) => token;
let root: string;
let deps: CorrectionDeps;

async function download(): Promise<string[]> {
  const files = course.work.flatMap((w) => w.files.map((f) => ({ ...f, ownerSubject: owner })));
  const drive = createFakeDrive({ files: new Map(files.map((f) => [f.id, f])), accessTokenSubject });
  let next = 0;
  const randomInt = (max: number) => next++ % max;
  await downloadTask({ ...deps, drive, randomInt }, { ...request, includeReturned: true });
  await reviewAllNotes(deps.store, request);
  return (await loadCorrectionPage(deps, request)).works.map((w) => w.code);
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  deps = {
    classroom: createFakeClassroom({ courses: [{ ...course, teacherSubject: owner }], accessTokenSubject }),
    store: new FileDownloadStore(root),
    corrections: new FileCorrectionStore(root),
    now: () => new Date('2026-10-20T08:00:00Z'),
  };
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('guidance for the AI', () => {
  it('keeps what the teacher adds, with codes instead of names', async () => {
    const [first = ''] = await download();
    const [student] = course.students;
    const text = `Valora las ideas.\r\n${student?.fullName} tiene más tiempo.`;
    const result = await preparePrompt(deps, request, [first], text);
    if (!result.ok) throw new Error(result.reason);
    const { guidance } = await loadCorrectionPage(deps, request);
    expect(guidance).toMatch(/^Valora las ideas\.\n\[T01-A\d{2}\] tiene más tiempo\.$/);
    expect(result.prompt).toContain(guidance);
    // Aunque no se pueda preparar, lo escrito no se pierde.
    expect(await preparePrompt(deps, request, [], 'Otra cosa')).toEqual({ ok: false, reason: 'none' });
    expect((await loadCorrectionPage(deps, request)).guidance).toBe('Otra cosa');
    const long = 'a'.repeat(MAX_GUIDANCE + 1);
    expect(await preparePrompt(deps, request, [first], long)).toEqual({ ok: false, reason: 'guidance' });
    expect((await loadCorrectionPage(deps, request)).guidance).toBe('Otra cosa');
    await clearCorrections(deps, request);
    expect((await loadCorrectionPage(deps, request)).guidance).toBe('');
  });
});

describe('attachments for the AI', () => {
  it('shows the attachments by code, and which ones have to be uploaded', async () => {
    await download();
    const page = await loadCorrectionPage(deps, request);
    const files = page.works.flatMap(({ code, files }) => files.map((f) => ({ code, ...f })));
    expect(files.length).toBeGreaterThan(0);
    for (const { code, name, upload } of files) {
      expect(name).toMatch(new RegExp(`^${code}[.-]`));
      expect(upload).toBe(!/\.(md|txt)$/.test(name));
    }
    // Lo que se dice que hay que subir es lo que luego pide el texto para la IA.
    const all = page.works.filter((w) => w.canPrepare).map((w) => w.code);
    const prepared = await preparePrompt(deps, request, all);
    if (!prepared.ok) throw new Error(prepared.reason);
    expect(files.filter((f) => f.upload).map((f) => f.name)).toEqual(prepared.attachments);
    // Ni el nombre original ni el del alumno.
    const shown = JSON.stringify(page.works);
    for (const { fullName } of course.students) expect(shown).not.toContain(fullName);
    for (const s of course.work[0]?.submissions ?? [])
      for (const a of s.attachments) expect(shown).not.toContain(a.title);
  });
});
