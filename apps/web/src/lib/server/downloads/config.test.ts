import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findProjectRoot, readDownloadsFolder } from './config';

const home = resolve('/casa/docente');
const project = resolve('/casa/docente/proyecto');
const read = (folder?: string, demo = false) =>
  readDownloadsFolder({ SAERTA_CARPETA_ENTREGAS: folder }, { home, project, demo });

describe('readDownloadsFolder', () => {
  it('uses the home folder, apart for the demo, or the chosen one', () => {
    expect(read()).toBe(join(home, 'SaerTa'));
    expect(read(' ', true)).toBe(join(home, 'SaerTa-demo'));
    expect(read(resolve('/otra'))).toBe(resolve('/otra'));
    expect(read(`${project}-entregas`)).toBe(`${project}-entregas`);
  });

  it('refuses the project folder and relative paths', () => {
    for (const bad of [project, join(project, 'entregas'), join(home, 'x', '..', 'proyecto', 'y')]) {
      expect(() => read(bad)).toThrow('dentro del proyecto');
    }
    expect(() => read('entregas')).toThrow('ruta completa');
  });

  it('finds the root of the project', () => {
    const root = findProjectRoot(import.meta.dirname);
    expect(join(root, 'apps/web/src/lib/server/downloads')).toBe(import.meta.dirname);
    expect(findProjectRoot(resolve('/'))).toBe(resolve('/'));
  });
});
