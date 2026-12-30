import { posix } from 'node:path';
import type { ZipEntry } from './zip';

// Lo común de Word y PowerPoint: XML dentro de un zip, con las imágenes nombradas en ficheros `.rels`.
const MAX_XML = 30 * 1024 * 1024;
export const MAX_IMAGE = 25 * 1024 * 1024;
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

export const decodeXml = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => {
    if (name) return ENTITIES[name] ?? all;
    const code = hex ? Number.parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

export function readXml(entries: readonly ZipEntry[], name: string): string | null {
  const entry = entries.find((e) => e.name === name);
  return entry ? new TextDecoder().decode(entry.read(MAX_XML)) : null;
}

/** Los ficheros que usa `part`, por el identificador con que los nombra. */
export function relatedEntries(entries: readonly ZipEntry[], part: string): (id: string) => ZipEntry | undefined {
  const folder = posix.dirname(part);
  const xml = readXml(entries, `${folder}/_rels/${posix.basename(part)}.rels`) ?? '';
  const targets = new Map<string, string>();
  for (const [tag] of xml.matchAll(/<Relationship\s[^>]*>/g)) {
    const id = /\sId="([^"]*)"/.exec(tag)?.[1];
    const target = /\sTarget="([^"]*)"/.exec(tag)?.[1];
    if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : posix.join(folder, target));
  }
  return (id) => entries.find((e) => e.name === targets.get(id));
}

/** El identificador de una imagen en su etiqueta. */
export const imageId = (tag: string) => /\sr:(?:embed|id|link)="([^"]*)"/.exec(tag)?.[1];
