import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileDownloadStore } from './file-download-store';

const key = (workId: string, owner = 'ana') => ({ owner, courseId: 'c1', workId });
let root: string;
let store: FileDownloadStore;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  store = new FileDownloadStore(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('FileDownloadStore', () => {
  it('gives each task its own number, also at the same time, and remembers it', async () => {
    const tasks = await Promise.all(['t1', 't2', 't1'].map((id) => store.findOrCreate(key(id))));
    expect(tasks.map((t) => t.number)).toEqual([1, 2, 1]);
    expect((await new FileDownloadStore(root).findOrCreate(key('t2'))).number).toBe(2);
  });

  it('no puedo ver lo de otro: another account has its own tasks', async () => {
    await store.findOrCreate(key('t1'));
    expect(await store.find(key('t1', 'leo'))).toBeNull();
    expect((await store.findOrCreate(key('t1', 'leo'))).number).toBe(2);
    await expect(store.save({ ...(await store.findOrCreate(key('t1'))), owner: 'leo' })).rejects.toThrow();
  });

  it('saves and reads a download', async () => {
    const task = await store.findOrCreate(key('t1'));
    const saved = {
      ...task,
      downloadedAt: new Date('2026-10-01T08:00:00Z'),
      submissions: [
        {
          submissionId: 's1',
          code: 7,
          files: ['T01-A07.txt'],
          notes: ['names' as const],
          reviewed: ['names' as const],
        },
      ],
    };
    await store.save(saved);
    expect(await store.find(key('t1'))).toEqual(saved);
    expect(await readdir(join(root, '_no-compartir'))).toEqual(['codigos.json']);
  });

  it('remembers which notes are reviewed', async () => {
    const task = await store.findOrCreate(key('t1'));
    const row = { submissionId: 's1', code: 7, files: [], notes: ['image' as const, 'names' as const], reviewed: [] };
    await store.save({ ...task, submissions: [row] });
    const reviewed = async () => (await store.find(key('t1')))?.submissions[0]?.reviewed;
    expect(await store.reviewNotes(key('t1'), 'T01-A07', ['names'], true)).toBe(true);
    expect(await store.reviewNotes(key('t1'), 'T01-A07', ['image'], true)).toBe(true);
    expect(await reviewed()).toEqual(['image', 'names']);
    expect(await store.reviewNotes(key('t1'), 'T01-A07', ['names'], false)).toBe(true);
    expect(await reviewed()).toEqual(['image']);
    expect(await store.reviewNotes(key('t1'), 'T01-A07', ['scan'], true)).toBe(false);
    expect(await store.reviewNotes(key('t1'), 'T01-A08', ['names'], true)).toBe(false);
    expect(await store.reviewNotes(key('t1'), 'T01-A07', ['names', 'scan'], true)).toBe(false);
    expect(await store.reviewNotes(key('t1'), 'T01-A07', [], true)).toBe(false);
    expect(await store.reviewNotes(key('t1', 'leo'), 'T01-A07', ['names'], true)).toBe(false);
    expect(await reviewed()).toEqual(['image']);
    expect(await store.reviewNotes(key('t1'), 'T01-A07', ['names', 'image'], true)).toBe(true);
    expect(await reviewed()).toEqual(['image', 'names']);
  });

  it('reads what was saved before notes were reviewed', async () => {
    const task = await store.findOrCreate(key('t1'));
    const row = { submissionId: 's1', code: 7, files: [], notes: ['names' as const], reviewed: [] };
    await store.save({ ...task, submissions: [row] });
    const path = join(root, '_no-compartir', 'codigos.json');
    const saved = JSON.parse(await readFile(path, 'utf8'));
    delete saved.tasks[0].submissions[0].reviewed;
    await writeFile(path, JSON.stringify(saved));
    expect((await new FileDownloadStore(root).find(key('t1')))?.submissions).toEqual([row]);
  });

  it('never replaces a damaged index', async () => {
    await store.findOrCreate(key('t1'));
    const path = join(root, '_no-compartir', 'codigos.json');
    await writeFile(path, '{"version":1');
    await expect(store.find(key('t1'))).rejects.toThrow();
    await expect(store.findOrCreate(key('t1'))).rejects.toThrow();
    expect(await readFile(path, 'utf8')).toBe('{"version":1');
  });

  it('writes and removes only its own files', async () => {
    await store.write(1, 'T01-A07.txt', 'hola');
    await store.write(1, 'T01-A08-2.jpg', new Uint8Array([1]));
    await writeFile(join(store.folder(1), 'apuntes.txt'), 'del docente');
    expect(await readFile(join(store.folder(1), 'T01-A07.txt'), 'utf8')).toBe('hola');
    expect(await store.read(1, 'T01-A08-2.jpg')).toEqual(new Uint8Array([1]));
    expect(await store.read(1, 'T01-A99.txt')).toBeNull();
    await store.remove(1, ['T01-A07.txt', 'T01-A08-2.jpg', 'T01-A99.txt']);
    expect(await readdir(store.folder(1))).toEqual(['apuntes.txt']);
    for (const name of ['../T01-A01.txt', 'T02-A01.txt', 'T01-A01.exe', 'apuntes.txt']) {
      await expect(store.write(1, name, 'x')).rejects.toThrow('nombre no válido');
      await expect(store.read(1, name)).rejects.toThrow('nombre no válido');
      await expect(store.remove(1, [name])).rejects.toThrow('nombre no válido');
    }
  });
});
