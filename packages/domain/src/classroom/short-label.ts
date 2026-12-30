import type { Resource, ResourceKind } from './classroom';

/** Lo que se ve de un adjunto cuando no cabe su nombre: su formato y, si hay varios iguales, un número. */
export interface ShortLabel {
  /** En mayúsculas («PDF»), si el nombre lleva una extensión conocida. */
  extension: string | null;
  kind: ResourceKind | GoogleFormat;
  number: number | null;
}
type GoogleFormat = 'document' | 'spreadsheet' | 'presentation';

// Lista cerrada: en «Tema 2.1» o «trabajo.final» lo que sigue al punto no es un formato.
const EXTENSIONS = new Set(
  (
    'pdf doc docx odt rtf txt md xls xlsx ods csv ppt pptx odp ' +
    'jpg jpeg png gif webp heic svg mp3 m4a wav ogg mp4 mov avi webm zip rar'
  ).split(' '),
);
const GOOGLE_FORMATS: [string, GoogleFormat][] = [
  ['https://docs.google.com/document/', 'document'],
  ['https://docs.google.com/spreadsheets/', 'spreadsheet'],
  ['https://docs.google.com/presentation/', 'presentation'],
];

function formatOf({ kind, title, link }: Resource): Omit<ShortLabel, 'number'> {
  if (kind !== 'drive') return { extension: null, kind };
  const extension = title.trim().split('.').slice(1).at(-1)?.toLowerCase();
  if (extension && EXTENSIONS.has(extension)) return { extension: extension.toUpperCase(), kind };
  const google = GOOGLE_FORMATS.find(([start]) => link?.startsWith(start));
  return { extension: null, kind: google?.[1] ?? kind };
}

export function shortLabels(resources: Resource[]): ShortLabel[] {
  const formats = resources.map(formatOf);
  const same = (a: (typeof formats)[number], b: typeof a) => a.kind === b.kind && a.extension === b.extension;
  return formats.map((format, index) => {
    const repeated = formats.filter((other) => same(format, other)).length > 1;
    const before = formats.slice(0, index).filter((other) => same(format, other)).length;
    return { ...format, number: repeated ? before + 1 : null };
  });
}
