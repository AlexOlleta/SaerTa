import { describe, expect, it } from 'vitest';
import type { Rubric } from '../classroom/classroom';
import { MAX_COMMENT, readReply } from './reply';

const level = (id: string) => ({ id, title: id, description: '', points: 1 });
const rubric: Rubric = {
  criteria: [
    { id: 'k1', title: 'A', description: '', levels: [level('a1'), level('a2')] },
    { id: '22', title: 'B', description: '', levels: [level('3')] },
  ],
};
const codes = new Set(['T01-A07', 'T01-A08']);
const good = {
  codigo: 'T01-A07',
  criterios: [
    { criterio: 22, nivel: 3, motivo: ' sí ' },
    { criterio: 'k1', nivel: 'a2', motivo: 'porque' },
  ],
  comentario: ' Bien ',
  aviso: '',
};
const content = {
  criteria: [
    { criterionId: 'k1', levelId: 'a2', reason: 'porque' },
    { criterionId: '22', levelId: '3', reason: 'sí' },
  ],
  comment: 'Bien',
  warning: '',
};
const read = (reply: unknown, r: Rubric | null = rubric) =>
  readReply(typeof reply === 'string' ? reply : JSON.stringify(reply), codes, r);

describe('readReply', () => {
  it('finds the JSON alone, in a code block, as a list or as a single work', () => {
    const expected = { ok: true, proposals: [{ code: 'T01-A07', content, incomplete: false }], discarded: 0 };
    const json = JSON.stringify({ trabajos: [good] });
    for (const reply of [json, `Aquí tienes:\n\`\`\`json\n${json}\n\`\`\`\n¿Algo más?`, [good], good]) {
      expect(read(reply)).toEqual(expected);
    }
  });

  it('says when there is no JSON', () => {
    for (const reply of ['', 'No puedo ayudarte', '{"trabajos": [', '} {', '{no}', 'null']) {
      expect(read(reply)).toEqual({ ok: false, reason: 'json' });
    }
  });

  it('discards unknown or repeated codes and what is not a work', () => {
    const second = { ...good, codigo: 'T01-A07', comentario: 'Otro' };
    const result = read({ trabajos: [good, second, { ...good, codigo: 'T02-A07' }, 'x', { comentario: 'a' }] });
    expect(result).toMatchObject({ ok: true, discarded: 4, proposals: [{ content: { comment: 'Bien' } }] });
    for (const reply of [{ trabajos: [] }, { trabajos: [{ ...good, codigo: 'x' }] }, {}]) {
      expect(read(reply)).toEqual({ ok: false, reason: 'empty' });
    }
  });

  it('leaves without level what is not in the rubric', () => {
    const levels = (criterios: unknown) => {
      const result = read([{ ...good, criterios }]);
      return (
        result.ok && [result.proposals[0]?.incomplete, result.proposals[0]?.content.criteria.map((c) => c.levelId)]
      );
    };
    expect(levels([{ criterio: 'k1', nivel: 'a1' }])).toEqual([true, ['a1', null]]);
    // El nivel existe, pero en otro criterio.
    expect(
      levels([
        { criterio: 'k1', nivel: '3' },
        { criterio: '22', nivel: '3' },
      ]),
    ).toEqual([true, [null, '3']]);
    expect(levels([{ criterio: 'k9', nivel: 'a1' }])).toEqual([true, [null, null]]);
    expect(levels([{ criterio: 'k1', nivel: null }])).toEqual([true, [null, null]]);
    expect(levels('nada')).toEqual([true, [null, null]]);
  });

  it('ignores a grade, and without a rubric also the criteria', () => {
    const result = read([{ ...good, nota: 10 }], null);
    expect(result).toEqual({
      ok: true,
      discarded: 0,
      proposals: [{ code: 'T01-A07', content: { criteria: [], comment: 'Bien', warning: '' }, incomplete: false }],
    });
  });

  it('an empty proposal is not one, but a reason or a warning is', () => {
    const empty = { codigo: 'T01-A07', criterios: [], comentario: ' ' };
    expect(read([empty])).toEqual({ ok: false, reason: 'empty' });
    expect(read([{ ...empty, aviso: 'Falta la foto' }])).toMatchObject({ ok: true });
    expect(read([{ ...empty, criterios: [{ criterio: 'k1', nivel: null, motivo: 'No se ve' }] }])).toMatchObject({
      ok: true,
      proposals: [{ incomplete: true }],
    });
    expect(read([{ ...empty, criterios: [{ criterio: 'k1', nivel: 'a1' }] }])).toMatchObject({ ok: true });
  });

  it('cuts endless texts', () => {
    const result = read([{ ...good, comentario: 'a'.repeat(MAX_COMMENT + 1), aviso: 7 }]);
    expect(result.ok && result.proposals[0]?.content.comment).toHaveLength(MAX_COMMENT);
    expect(result.ok && result.proposals[0]?.content.warning).toBe('');
  });
});
