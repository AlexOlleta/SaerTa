import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Correction } from '@saerta/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileCorrectionStore } from './file-correction-store';

const task = { owner: 'ana', courseId: 'c1', workId: 't1', number: 1 };
const at = new Date('2026-10-20T08:00:00Z');
const correction: Correction = {
  submissionId: 's1',
  proposal: { at, criteria: [{ criterionId: 'k', levelId: null, reason: 'r' }], comment: 'c', warning: '' },
  validation: {
    at,
    levels: [{ criterionId: 'k', levelId: null, points: 2.5, manualPoints: true }],
    grade: 2.5,
    manualGrade: false,
    comment: 'c',
  },
  passedAt: at,
  published: { at, comment: 'Bien', sure: true },
};
let root: string;
let store: FileCorrectionStore;
const path = () => join(root, '_no-compartir', 'correcciones', 'T01.json');
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  store = new FileCorrectionStore(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('FileCorrectionStore', () => {
  it('saves, changes and remembers corrections', async () => {
    expect(await store.read(task)).toEqual(new Map());
    await store.change(task, ['s1', 's2'], (c) => ({ ...correction, submissionId: c.submissionId }));
    await store.change(task, ['s2'], (c) => ({ ...c, validation: null }));
    expect(await new FileCorrectionStore(root).read(task)).toEqual(
      new Map([
        ['s1', correction],
        ['s2', { ...correction, submissionId: 's2', validation: null }],
      ]),
    );
  });

  it('loses nothing when several changes come together', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `s${i}`);
    await Promise.all(ids.map((id) => store.change(task, [id], (c) => c)));
    expect([...(await store.read(task)).keys()].sort()).toEqual(ids);
  });

  it('clears one task only', async () => {
    const other = { ...task, workId: 't2', number: 2 };
    for (const t of [task, other]) await store.change(t, ['s1'], () => correction);
    await store.clear(task);
    expect((await store.read(task)).size).toBe(0);
    expect((await store.read(other)).size).toBe(1);
  });

  it('remembers what the teacher tells the AI until it is cleared', async () => {
    expect(await store.guidance(task)).toBe('');
    await store.setGuidance(task, 'Valora las ideas');
    expect(await new FileCorrectionStore(root).guidance(task)).toBe('Valora las ideas');
    await store.clear(task);
    expect(await store.guidance(task)).toBe('');
  });

  it('no puedo ver lo de otro', async () => {
    await store.change(task, ['s1'], () => correction);
    for (const change of [{ owner: 'leo' }, { courseId: 'c2' }, { workId: 't2' }]) {
      const stranger = { ...task, ...change };
      await expect(store.read(stranger)).rejects.toThrow('de otra tarea');
      await expect(store.change(stranger, ['s1'], (c) => c)).rejects.toThrow('de otra tarea');
      await expect(store.guidance(stranger)).rejects.toThrow('de otra tarea');
      await expect(store.setGuidance(stranger, 'x')).rejects.toThrow('de otra tarea');
      await expect(store.clear(stranger)).rejects.toThrow('de otra tarea');
    }
    expect((await store.read(task)).size).toBe(1);
  });

  it('reads what was saved before exact points and phase 4', async () => {
    await store.change(task, ['s1'], () => correction);
    const saved = JSON.parse(await readFile(path(), 'utf8'));
    delete saved.guidance;
    delete saved.corrections[0].passedAt;
    delete saved.corrections[0].published;
    saved.corrections[0].validation.levels = [{ criterionId: 'k', levelId: 'n', points: 2 }];
    await writeFile(path(), JSON.stringify(saved));
    const read = (await store.read(task)).get('s1');
    expect(await store.guidance(task)).toBe('');
    expect(read?.passedAt).toBeNull();
    expect(read?.published).toBeNull();
    expect(read?.validation?.levels).toEqual([{ criterionId: 'k', levelId: 'n', points: 2, manualPoints: false }]);
  });

  it('never replaces a damaged file', async () => {
    await store.change(task, ['s1'], () => correction);
    await writeFile(path(), '{');
    await expect(store.read(task)).rejects.toThrow();
    await expect(store.change(task, ['s1'], () => correction)).rejects.toThrow();
    expect(await readFile(path(), 'utf8')).toBe('{');
  });
});
