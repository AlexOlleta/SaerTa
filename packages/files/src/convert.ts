import { readDocx } from './docx';
import { type EmbeddedImage, imageCollector } from './embedded';
import { cleanImage, type ImageExtension } from './images';
import { readPdf } from './pdf';
import { readPptx } from './pptx';

type Format = 'googleDoc' | 'googleSlides' | 'docx' | 'pptx' | 'pdf' | 'image' | 'text';

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const FORMATS: Readonly<Record<string, Format>> = {
  'application/vnd.google-apps.document': 'googleDoc',
  'application/vnd.google-apps.presentation': 'googleSlides',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  [PPTX]: 'pptx',
  'application/pdf': 'pdf',
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'text/plain': 'text',
  'text/markdown': 'text',
  'text/csv': 'text',
};
const EXPORTS: Partial<Record<Format, string>> = { googleDoc: 'text/markdown', googleSlides: PPTX };

/**
 * Cómo pedirlo a Drive: `exportAs`, solo para los documentos de Google; `ifTooBig`, lo que se pide si así pasa
 * del límite de Google (10 MB). `null` si no se admite.
 */
export function readingPlan(mimeType: string): { exportAs: string | null; ifTooBig: string | null } | null {
  const format = Object.hasOwn(FORMATS, mimeType) ? FORMATS[mimeType] : undefined;
  if (!format) return null;
  return { exportAs: EXPORTS[format] ?? null, ifTooBig: format === 'googleSlides' ? 'text/plain' : null };
}

export interface TextContent {
  text: string;
  /** Las que llevaba dentro, en el orden de sus marcas `[imagen 1]`. */
  images: EmbeddedImage[];
  /** No falta nada: ni imágenes, ni tablas, ni fórmulas. */
  complete: boolean;
}

export type Converted =
  | ({ kind: 'text'; extension: 'md' | 'txt' } & TextContent)
  | { kind: 'image'; extension: ImageExtension; bytes: Uint8Array }
  | { kind: 'scan'; extension: 'pdf'; bytes: Uint8Array }
  | { kind: 'failed' };

function decode(bytes: Uint8Array): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  if (utf16) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Google mete las imágenes del documento al final del Markdown, codificadas: se sacan aparte. Se quitan los
 * anclajes de los títulos (`{#ana-perez}`) y los enlaces a ellos, que repiten el título y con él un nombre.
 */
function readGoogleDoc(markdown: string): TextContent {
  const collector = imageCollector();
  const data = new Map<string, string>();
  const text = markdown
    .replace(/^\[([^\]\n]+)\]:\s*<data:([^>\n]*)>[ \t]*$/gm, (_, id: string, uri: string) => {
      data.set(id, uri);
      return '';
    })
    .replace(/!\[[^\]\n]*\](?:\[([^\]\n]*)\]|\([^)\n]*\))/g, (all, id?: string) =>
      collector.mark(id ?? all, () => {
        const uri = data.get(id ?? '');
        return uri ? Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64') : null;
      }),
    )
    .replace(/^(#{1,6} [^\n]*?)[ \t]*\{#[^}\n]*\}[ \t]*$/gm, '$1')
    .replace(/\]\(#[^)\n]*\)/g, ']');
  return { text, images: collector.images, complete: collector.complete };
}

const tidy = (text: string) =>
  `${text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;

const textResult = (extension: 'md' | 'txt', content: TextContent): Converted => ({
  kind: 'text',
  extension,
  ...content,
  text: tidy(content.text),
});

async function convert(format: Format, bytes: Uint8Array): Promise<Converted> {
  switch (format) {
    case 'googleDoc':
      return textResult('md', readGoogleDoc(decode(bytes)));
    case 'googleSlides':
      // Un zip es la presentación; si no, el texto que se pide cuando es demasiado grande.
      if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3) return textResult('txt', readPptx(bytes));
      return textResult('txt', { text: decode(bytes), images: [], complete: false });
    case 'text':
      return textResult('txt', { text: decode(bytes), images: [], complete: true });
    case 'docx':
      return textResult('txt', readDocx(bytes));
    case 'pptx':
      return textResult('txt', readPptx(bytes));
    case 'pdf': {
      const content = await readPdf(bytes);
      return content ? textResult('txt', content) : { kind: 'scan', extension: 'pdf', bytes };
    }
    case 'image':
      return { kind: 'image', ...cleanImage(bytes) };
  }
}

/** Convierte un fichero ya leído. Un fichero dañado o raro da `failed`, nunca una excepción. */
export async function convertFile(mimeType: string, bytes: Uint8Array): Promise<Converted> {
  const format = Object.hasOwn(FORMATS, mimeType) ? FORMATS[mimeType] : undefined;
  if (!format) return { kind: 'failed' };
  try {
    return await convert(format, bytes);
  } catch {
    return { kind: 'failed' };
  }
}
