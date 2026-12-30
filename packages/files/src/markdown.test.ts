import { describe, expect, it } from 'vitest';
import { type Block, readMarkdown } from './markdown';

const text = (value: string) => ({ kind: 'text', text: value });
const paragraph = (...children: unknown[]) => ({ kind: 'paragraph', children });

describe('readMarkdown', () => {
  it('reads what a Google document exports', () => {
    const blocks = readMarkdown(
      '# Título\n\nUno **dos** *tres* ~~cuatro~~ `cinco`\nseis\\. siete\n\n---\n\n> cita\n\n```\ncódigo\n```\n',
    );
    expect(blocks).toEqual([
      { kind: 'heading', level: 1, children: [text('Título')] },
      paragraph(
        text('Uno '),
        { kind: 'strong', children: [text('dos')] },
        text(' '),
        { kind: 'em', children: [text('tres')] },
        text(' '),
        { kind: 'del', children: [text('cuatro')] },
        text(' '),
        { kind: 'code', text: 'cinco' },
        { kind: 'break' },
        text('seis'),
        text('.'),
        text(' siete'),
      ),
      { kind: 'rule' },
      { kind: 'quote', children: [paragraph(text('cita'))] },
      { kind: 'code', text: 'código' },
    ]);
  });

  it('reads nested lists and tables', () => {
    expect(readMarkdown('3. a\n   * b\n')).toEqual([
      {
        kind: 'list',
        ordered: true,
        start: 3,
        items: [[paragraph(text('a')), { kind: 'list', ordered: false, start: 1, items: [[paragraph(text('b'))]] }]],
      },
    ]);
    expect(readMarkdown('| a | b |\n| --- | --- |\n| 1 | **2** |\n')).toEqual([
      {
        kind: 'table',
        header: [[text('a')], [text('b')]],
        rows: [[[text('1')], [{ kind: 'strong', children: [text('2')] }]]],
      },
    ]);
  });

  it('does not skip heading levels', () => {
    const levels = readMarkdown('### a\n\n###### b\n\n# c\n\n### d\n').map((b) => b.kind === 'heading' && b.level);
    expect(levels).toEqual([1, 2, 1, 2]);
  });

  it('shows HTML as text and only links to the web', () => {
    expect(readMarkdown('<script>alert(1)</script>\n')).toEqual([paragraph(text('<script>alert(1)</script>\n'))]);
    expect(readMarkdown('a <b>c</b>')).toEqual([paragraph(text('a '), text('<b>'), text('c'), text('</b>'))]);
    expect(readMarkdown('[a](https://example.com/x)')).toEqual([
      paragraph({ kind: 'link', href: 'https://example.com/x', children: [text('a')] }),
    ]);
    for (const href of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,x',
      '/auth/login',
      '//example.com',
    ]) {
      expect(readMarkdown(`[a](${href})`)).toEqual([paragraph(text('a'))]);
    }
  });

  it('survives absurd nesting', () => {
    const depth = (blocks: Block[]): number =>
      1 + Math.max(0, ...blocks.map((b) => (b.kind === 'quote' ? depth(b.children) : 0)));
    expect(depth(readMarkdown(`${'>'.repeat(200)} a`))).toBeLessThan(30);
    expect(JSON.stringify(readMarkdown(`${'>'.repeat(50_000)} a`))).toContain('a');
    expect(JSON.stringify(readMarkdown(`${'*'.repeat(60)}a${'*'.repeat(60)}`))).toContain('a');
  });
});
