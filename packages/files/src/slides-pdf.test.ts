import { createPdf, createPng, createPptx } from '@saerta/fixtures';
import { describe, expect, it } from 'vitest';
import { convertFile } from './convert';

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const SLIDES = 'application/vnd.google-apps.presentation';
const PDF = 'application/pdf';
const SECRET = 'Eva Gil';
const png = createPng(40, 40, [1, 2, 3], SECRET);

async function read(mimeType: string, data: Uint8Array) {
  const result = await convertFile(mimeType, data);
  if (result.kind !== 'text') throw new Error(result.kind);
  return result;
}
const latin1 = (data?: Uint8Array) => Buffer.from(data ?? []).toString('latin1');

describe('presentations', () => {
  const p = (text: string) => `<a:p><a:r><a:t>${text}</a:t></a:r></a:p>`;
  const pic = '<p:pic><p:blipFill><a:blip r:embed="rId9"></a:blip></p:blipFill></p:pic>';

  it('reads the slides in their order, each image once and without its data', async () => {
    const file = createPptx([p('Uno &amp; dos') + pic, p('Tres') + pic], SECRET, png);
    for (const type of [PPTX, SLIDES]) {
      const { text, images, complete } = await read(type, file);
      expect(text).toBe('Uno & dos\n[imagen 1]\n\nTres\n[imagen 1]\n');
      expect(images).toHaveLength(1);
      expect(latin1(images[0]?.bytes)).not.toContain(SECRET);
      expect(complete).toBe(true);
    }
  });

  it('skips the copy for old versions', async () => {
    const xml = `<mc:Choice>${p('a')}</mc:Choice><mc:Fallback>${p('a')}</mc:Fallback>`;
    expect((await read(PPTX, createPptx([xml], SECRET))).text).toBe('a\n');
  });

  it('says when something is missing', async () => {
    const complete = async (xml: string) => (await read(PPTX, createPptx([xml], SECRET))).complete;
    expect(await complete(`<a:prstGeom prst="rect"/>${p('a')}`)).toBe(true);
    for (const xml of [pic, '<a:tbl>', '<p:cxnSp>', '<a:prstGeom prst="rightArrow"/>'])
      expect(await complete(p('a') + xml)).toBe(false);
  });

  it('a broken one fails without throwing', async () => {
    expect(await convertFile(PPTX, new TextEncoder().encode('no es una presentación'))).toEqual({ kind: 'failed' });
  });

  it('takes the plain text that Google gives when the presentation is too big', async () => {
    expect(await read(SLIDES, new TextEncoder().encode('Hola'))).toMatchObject({ text: 'Hola\n', complete: false });
  });
});

describe('PDF with images', () => {
  const lines = ['Comentario del texto', 'La niña lee en su casa.'];

  it('takes them out after the text of their page', async () => {
    const { text, images, complete } = await read(PDF, createPdf(lines, 40));
    expect(text).toBe('Comentario del texto\nLa niña lee en su casa.\n[imagen 1]\n');
    expect(images.map((i) => i.extension)).toEqual(['png']);
    expect(Buffer.from(images[0]?.bytes ?? []).readUInt32BE(16)).toBe(40);
    expect(complete).toBe(false);
  });

  it('leaves out bullets and icons', async () => {
    expect((await read(PDF, createPdf(lines, 31))).images).toEqual([]);
  });
});
