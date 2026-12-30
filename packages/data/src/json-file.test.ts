import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { JsonFile } from './json-file';

let root: string;
let path: string;
const file = () => new JsonFile(path, z.object({ count: z.number() }), () => ({ count: 0 }));
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'saerta-test-'));
  path = join(root, 'datos.json');
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('JsonFile', () => {
  it('saves even if someone is reading the file at that moment', async () => {
    await writeFile(path, '{"count":1}');
    // En Windows, un fichero abierto no se puede sustituir hasta que se cierra.
    const reader = await open(path, 'r');
    const saved = file().change((content) => {
      content.count += 1;
    });
    setTimeout(() => reader.close(), 100);
    await saved;
    expect(await file().read()).toEqual({ count: 2 });
  });

  it('loses nothing with reads and changes at the same time', async () => {
    const shared = file();
    const all = Array.from({ length: 30 }, () => [
      shared.change((content) => {
        content.count += 1;
      }),
      file().read(),
    ]).flat();
    await Promise.all(all);
    expect(await shared.read()).toEqual({ count: 30 });
  });

  it('fails if it cannot be saved', async () => {
    path = join(root, 'datos.json', 'otro.json');
    await writeFile(join(root, 'datos.json'), '');
    await expect(file().change(() => {})).rejects.toThrow();
  });
});
