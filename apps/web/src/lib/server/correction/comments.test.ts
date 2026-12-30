import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { savedInTask } from './comments';

const target = { owner: 'docente-1', courseId: 'c1', workId: 't1' };
const at = new Date('2026-10-20T08:00:00Z');
let root: string;
let stores: { store: FileDownloadStore; corrections: FileCorrectionStore };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  stores = { store: new FileDownloadStore(root), corrections: new FileCorrectionStore(root) };
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function validate(comments: Record<string, string>) {
  const task = await stores.store.findOrCreate(target);
  await stores.corrections.change(task, Object.keys(comments), (current) => {
    const comment = comments[current.submissionId] ?? '';
    return { ...current, validation: { at, levels: [], grade: null, manualGrade: false, comment } };
  });
}

const taskComments = async (key: typeof target) => (await savedInTask(stores, key)).comments;

it('gives the comment of each submission that has one', async () => {
  expect(await taskComments(target)).toEqual(new Map());
  await validate({ e1: 'Bien', e2: '' });
  expect(await taskComments(target)).toEqual(new Map([['e1', { text: 'Bien', state: 'ready' }]]));
});

it('does not give those of another teacher', async () => {
  await validate({ e1: 'Bien' });
  expect(await taskComments({ ...target, owner: 'docente-2' })).toEqual(new Map());
});

it('knows if the correction has started', async () => {
  const started = async () => (await savedInTask(stores, target)).started;
  expect(await started()).toBe(false);
  const task = await stores.store.findOrCreate(target);
  expect(await started()).toBe(false);
  const submission = { submissionId: 'e1', code: 1, files: ['T01-A01.md'], notes: [], reviewed: [] };
  await stores.store.save({ ...task, submissions: [submission] });
  expect(await started()).toBe(true);
  await stores.store.save({ ...task, submissions: [{ ...submission, files: [] }] });
  expect(await started()).toBe(false);
  await validate({ e1: '' });
  expect(await started()).toBe(true);
});
