import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { icon, ripple, stroke, toSvg, word } from './logo.mjs';

const root = join(import.meta.dirname, '../..');
const read = (file) => readFile(join(root, file), 'utf8');

describe('logo', () => {
  it('no deja medidas sin calcular', () => {
    for (const pieces of [word(), icon({ small: true }), icon({ small: false }), stroke(), ripple()]) {
      assert.doesNotMatch(toSvg(pieces, { viewBox: '0 0 1 1' }), /NaN|undefined/);
    }
  });

  it('en pequeño va plano, sin sombras', () => {
    assert.ok(icon({ small: true }).every((piece) => !piece.opacity && !piece.clip));
    assert.ok(icon({ small: false }).some((piece) => piece.clip));
  });

  it('los ficheros guardados son los del dibujo: si falla, `pnpm run logo`', async () => {
    const square = { viewBox: '0 0 64 64', title: 'SaerTa' };
    assert.equal(await read('apps/web/static/logo.svg'), toSvg(word(), { viewBox: '-7 6 314 112', title: 'SaerTa' }));
    assert.equal(await read('apps/web/static/favicon.svg'), toSvg(icon({ small: true }), square));
    assert.equal(await read('apps/web/static/trazo.svg'), toSvg(stroke(), { viewBox: '0 0 96 12', title: 'Trazo' }));
    assert.equal(await read('apps/web/static/onda.svg'), toSvg(ripple(), { viewBox: '0 0 60 10', title: 'Onda' }));
    assert.deepEqual(JSON.parse(await read('apps/extension/src/logo.json')), icon({ small: true }));
  });
});
