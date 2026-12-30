import { createDocx, createPng, createZip } from '@saerta/fixtures';
import { describe, expect, it } from 'vitest';
import { convertFile } from './convert';
import { imageCollector } from './embedded';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOC = 'application/vnd.google-apps.document';
const SECRET = 'Eva Gil';
const png = createPng(2, 2, [1, 2, 3], SECRET);

async function read(mimeType: string, data: Uint8Array) {
  const result = await convertFile(mimeType, data);
  if (result.kind !== 'text') throw new Error(result.kind);
  return result;
}
const doc = (markdown: string) => read(DOC, new TextEncoder().encode(markdown));
const uri = (bytes: Uint8Array) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;

describe('images inside a Google document', () => {
  it('takes them out, without their data, and marks where they were', async () => {
    const { text, images, complete } = await doc(
      `# Tema\r\n\r\nUno ![][image1] dos ![mar][image2] y ![][image1]\n\n[image1]: <${uri(png)}>\n\n[image2]: <${uri(createPng(1, 1, [9, 9, 9]))}>\n`,
    );
    expect(text).toBe('# Tema\n\nUno [imagen 1] dos [imagen 2] y [imagen 1]\n');
    expect(images.map((i) => i.extension)).toEqual(['png', 'png']);
    expect(Buffer.from(images[0]?.bytes ?? []).toString('latin1')).not.toContain(SECRET);
    expect(complete).toBe(true);
  });

  it('says when one is missing', async () => {
    const lost = [
      '![][image1]\n\n[image1]: <data:image/gif;base64,AAAA>\n',
      '![][otra]\n',
      '![x](https://example.com/a.png)\n',
    ];
    for (const markdown of lost)
      expect(await doc(markdown)).toMatchObject({ text: '[imagen]\n', images: [], complete: false });
  });
});

describe('images inside a Word file', () => {
  it('takes them out and marks where they were', async () => {
    const { text, images, complete } = await read(DOCX, createDocx(['Uno'], SECRET, png));
    expect(text).toBe('Uno\n[imagen 1]\n');
    expect(images).toHaveLength(1);
    expect(Buffer.from(images[0]?.bytes ?? []).toString('latin1')).not.toContain(SECRET);
    expect(complete).toBe(true);
  });

  it('says when something is missing', async () => {
    const file = (body: string) => createZip({ 'word/document.xml': `<w:body>${body}</w:body>` });
    expect(await read(DOCX, file('<w:p><a:blip r:embed="rId1"/></w:p>'))).toMatchObject({
      text: '[imagen]\n',
      complete: false,
    });
    expect((await read(DOCX, file('<w:tbl><w:tc><w:p><w:t>a</w:t></w:p></w:tc></w:tbl>'))).complete).toBe(false);
    expect((await read(DOCX, file('<w:p><m:oMath><m:t>x</m:t></m:oMath></w:p>'))).complete).toBe(false);
    expect((await read(DOCX, file('<w:p><w:t>a</w:t></w:p>'))).complete).toBe(true);
  });
});

describe('imageCollector', () => {
  it('stops at a reasonable number', () => {
    const collector = imageCollector();
    for (let i = 0; i < 31; i++) collector.mark(String(i), () => png);
    expect(collector.images).toHaveLength(30);
    expect(collector.complete).toBe(false);
  });
});
