import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { listarSinGit } from './ficheros.mjs';

describe('listarSinGit', () => {
  let raiz;
  before(() => {
    raiz = mkdtempSync(join(tmpdir(), 'ficheros-'));
    const ficheros = [
      'README.md',
      '.env.local',
      '.env.example',
      '.datos-sensibles.local',
      'src/datos.csv',
      'src/lib/a.ts',
      'node_modules/x/index.js',
      'apps/web/node_modules/x/index.js',
      'apps/web/build/index.js',
    ];
    for (const f of ficheros) {
      mkdirSync(join(raiz, f, '..'), { recursive: true });
      writeFileSync(join(raiz, f), 'x');
    }
  });
  after(() => rmSync(raiz, { recursive: true, force: true }));

  it('recorre el proyecto y omite solo lo que git tampoco subiría', () => {
    assert.deepEqual(listarSinGit(raiz).sort(), ['.env.example', 'README.md', 'src/datos.csv', 'src/lib/a.ts']);
  });
});
