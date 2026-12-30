import { lexer, type Token, type Tokens } from 'marked';

// Markdown de un trabajo como bloques para pintar. Nunca HTML: lo escribe el alumnado y es una entrada externa.
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong' | 'em' | 'del'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] }
  | { kind: 'break' };

export type Block =
  /** `level`: 1 a 6, sin saltos entre un título y el siguiente. */
  | { kind: 'heading'; level: number; children: Inline[] }
  | { kind: 'paragraph'; children: Inline[] }
  | { kind: 'list'; ordered: boolean; start: number; items: Block[][] }
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] }
  | { kind: 'code'; text: string }
  | { kind: 'quote'; children: Block[] }
  | { kind: 'rule' };

/** Más anidado que esto no es un trabajo: se enseña como texto. */
const MAX_DEPTH = 20;

const plain = (text: string): Inline => ({ kind: 'text', text });

function webLink(href: string): string | null {
  const url = URL.parse(href);
  return url?.protocol === 'https:' || url?.protocol === 'http:' ? url.href : null;
}

function readInline(tokens: readonly Token[], depth: number): Inline[] {
  if (depth > MAX_DEPTH) return [plain(tokens.map((t) => t.raw).join(''))];
  return tokens.flatMap((token): Inline[] => {
    const children = () => readInline(('tokens' in token && token.tokens) || [], depth + 1);
    switch (token.type) {
      case 'strong':
      case 'em':
      case 'del':
        return [{ kind: token.type, children: children() }];
      case 'link': {
        const href = webLink((token as Tokens.Link).href);
        return href ? [{ kind: 'link', href, children: children() }] : children();
      }
      case 'codespan':
        return [{ kind: 'code', text: (token as Tokens.Codespan).text }];
      case 'br':
        return [{ kind: 'break' }];
      case 'text':
        return 'tokens' in token && token.tokens ? children() : [plain((token as Tokens.Text).text)];
      case 'escape':
        return [plain((token as Tokens.Escape).text)];
      default:
        return [plain(token.raw)];
    }
  });
}

function readBlocks(tokens: readonly Token[], depth: number, headings: { last: number }): Block[] {
  if (depth > MAX_DEPTH) return [{ kind: 'paragraph', children: [plain(tokens.map((t) => t.raw).join(''))] }];
  const inline = (list: readonly Token[] | undefined) => readInline(list ?? [], depth + 1);
  return tokens.flatMap((token): Block[] => {
    switch (token.type) {
      case 'space':
      case 'def':
        return [];
      case 'heading':
        headings.last = Math.min((token as Tokens.Heading).depth, headings.last + 1);
        return [{ kind: 'heading', level: headings.last, children: inline(token.tokens) }];
      case 'paragraph':
        return [{ kind: 'paragraph', children: inline(token.tokens) }];
      case 'list': {
        const { ordered, start, items } = token as Tokens.List;
        const read = items.map((item) => readBlocks(item.tokens, depth + 1, headings));
        return [{ kind: 'list', ordered, start: start || 1, items: read }];
      }
      case 'table': {
        const { header, rows } = token as Tokens.Table;
        const cells = (row: Tokens.TableCell[]) => row.map((cell) => inline(cell.tokens));
        return [{ kind: 'table', header: cells(header), rows: rows.map(cells) }];
      }
      case 'code':
        return [{ kind: 'code', text: (token as Tokens.Code).text }];
      case 'blockquote':
        return [{ kind: 'quote', children: readBlocks(token.tokens ?? [], depth + 1, headings) }];
      case 'hr':
        return [{ kind: 'rule' }];
      default:
        // El texto suelto de una lista y el HTML, que se enseña escrito.
        return [
          { kind: 'paragraph', children: token.type === 'text' ? readInline([token], depth + 1) : [plain(token.raw)] },
        ];
    }
  });
}

/** Lo que no se pueda interpretar se enseña como texto: un trabajo raro no rompe la pantalla. */
export function readMarkdown(markdown: string): Block[] {
  try {
    // `breaks`: en un documento de Google, cada salto de línea lo puso quien escribía.
    return readBlocks(lexer(markdown, { gfm: true, breaks: true }), 0, { last: 0 });
  } catch {
    return [{ kind: 'paragraph', children: [plain(markdown)] }];
  }
}
