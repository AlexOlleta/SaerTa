/** Las imágenes de un documento van en su texto como `[imagen T01-A07-2.png]` (docs/specs/fase-2.md). */
export const WORK_IMAGES = Symbol('imágenes del trabajo');
export interface WorkImages {
  readonly names: readonly string[];
  /** Donde se sirven. */
  readonly path: string;
}

const MARK = /\[imagen (T\d{2,}-A\d{2,}-\d+\.(?:jpg|png|webp))\]/g;

export const imageMark = (name: string) => `[imagen ${name}]`;

/** Parte el texto por sus imágenes. Una que no esté en `names` se queda escrita. */
export function splitImages(text: string, names: readonly string[]): { text: string; image: string | null }[] {
  const parts: { text: string; image: string | null }[] = [];
  let at = 0;
  for (const { index, 0: mark, 1: name = '' } of text.matchAll(MARK)) {
    if (!names.includes(name)) continue;
    if (index > at) parts.push({ text: text.slice(at, index), image: null });
    parts.push({ text: '', image: name });
    at = index + mark.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), image: null });
  return parts;
}
