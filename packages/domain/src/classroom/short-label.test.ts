import { expect, test } from 'vitest';
import type { Resource } from './classroom';
import { shortLabels } from './short-label';

const drive = (title: string, link: string | null = 'https://drive.google.com/open?id=x'): Resource => ({
  kind: 'drive',
  title,
  link,
});

test.each([
  ['mural.pdf', 'PDF'],
  ['trabajo.final.DOCX', 'DOCX'],
  ['foto.jpg ', 'JPG'],
])('%s se queda en %s', (title, extension) => {
  expect(shortLabels([drive(title)])).toEqual([{ extension, kind: 'drive', number: null }]);
});

test.each(['Tema 2.1', 'trabajo.final', 'pdf', '', 'mural.'])('«%s» no lleva un formato conocido', (title) => {
  expect(shortLabels([drive(title)])).toEqual([{ extension: null, kind: 'drive', number: null }]);
});

test.each([
  ['document', 'document'],
  ['spreadsheets', 'spreadsheet'],
  ['presentation', 'presentation'],
  ['drawings', 'drive'],
])('un archivo de Google se conoce por su dirección: %s', (path, kind) => {
  const link = `https://docs.google.com/${path}/d/x`;
  expect(shortLabels([drive('Guion', link)])).toEqual([{ extension: null, kind, number: null }]);
});

test('sin dirección, es un archivo sin más', () => {
  expect(shortLabels([drive('Guion', null)])).toEqual([{ extension: null, kind: 'drive', number: null }]);
});

test('un enlace es un enlace, aunque su título acabe en .pdf', () => {
  const link: Resource = { kind: 'link', title: 'apuntes.pdf', link: 'https://docs.google.com/document/d/x' };
  expect(shortLabels([link])).toEqual([{ extension: null, kind: 'link', number: null }]);
});

test('solo se numeran los que se repiten', () => {
  const labels = shortLabels([drive('a.pdf'), drive('Guion'), drive('b.jpg'), drive('c.PDF'), drive('d.pdf')]);
  expect(labels.map((l) => [l.extension, l.number])).toEqual([
    ['PDF', 1],
    [null, null],
    ['JPG', null],
    ['PDF', 2],
    ['PDF', 3],
  ]);
});

test('un documento y una hoja de Google no se cuentan juntos', () => {
  const google = (path: string) => drive('Guion', `https://docs.google.com/${path}/d/x`);
  expect(shortLabels([google('document'), google('spreadsheets')]).map((l) => l.number)).toEqual([null, null]);
});
