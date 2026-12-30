import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { comandoRevisor, construirPrompt, interpretarVeredicto, LIMITE_DIFF } from './revision.mjs';

describe('interpretarVeredicto', () => {
  it('acepta solo un VEREDICTO: APTO en la última línea', () => {
    assert.equal(interpretarVeredicto('Todo correcto.\n\nVEREDICTO: APTO\n'), 'APTO');
    assert.equal(interpretarVeredicto('Sin problemas.\n**VEREDICTO: APTO**'), 'APTO');
  });

  it('bloquea un NO APTO', () => {
    assert.equal(interpretarVeredicto('Falta un test.\nVEREDICTO: NO APTO'), 'NO APTO');
  });

  it('bloquea respuestas vacías, ambiguas o sin veredicto', () => {
    assert.equal(interpretarVeredicto(''), 'NO APTO');
    assert.equal(interpretarVeredicto('Parece bien.'), 'NO APTO');
    assert.equal(interpretarVeredicto('VEREDICTO: APTO\nVEREDICTO: NO APTO'), 'NO APTO');
    assert.equal(interpretarVeredicto('VEREDICTO: NO APTO\nVEREDICTO: APTO'), 'NO APTO');
    assert.equal(interpretarVeredicto('VEREDICTO: APTO\nPero revisa el fichero X.'), 'NO APTO');
    assert.equal(interpretarVeredicto('VEREDICTO: APTO, aunque con dudas'), 'NO APTO');
    assert.equal(interpretarVeredicto('veredicto: apto'), 'NO APTO');
  });
});

describe('construirPrompt', () => {
  const partes = { diff: '+const x = 1;', estandares: '# Estándares', checklist: '- [ ] tests' };

  it('incluye diff, estándares y checklist delimitados', () => {
    const prompt = construirPrompt(partes);
    assert.match(prompt, /<estandares>\n# Estándares\n<\/estandares>/);
    assert.match(prompt, /<checklist>\n- \[ \] tests\n<\/checklist>/);
    assert.match(prompt, /<diff>\n\+const x = 1;\n<\/diff>/);
    assert.match(prompt, /VEREDICTO: APTO/);
    assert.match(prompt, /VEREDICTO: NO APTO/);
  });

  it('rechaza un diff vacío o demasiado grande', () => {
    assert.throws(() => construirPrompt({ ...partes, diff: '  \n' }), /vacío/);
    assert.throws(() => construirPrompt({ ...partes, diff: 'x'.repeat(LIMITE_DIFF + 1) }), /grande/);
  });
});

describe('comandoRevisor', () => {
  it('conoce gemini y claude sin herramientas', () => {
    assert.equal(comandoRevisor('gemini').cmd, 'gemini');
    const claude = comandoRevisor('claude');
    assert.equal(claude.cmd, 'claude');
    assert.ok(claude.args.includes('-p'));
    assert.ok(claude.args.includes('--tools'));
  });

  it('usa gemini por defecto y rechaza revisores desconocidos', () => {
    assert.equal(comandoRevisor(undefined).cmd, 'gemini');
    assert.throws(() => comandoRevisor('otro'), /SAERTA_REVISOR/);
  });
});
