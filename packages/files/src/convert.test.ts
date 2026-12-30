import { createDocx, createJpeg, createPdf, createZip } from '@saerta/fixtures';
import { describe, expect, it } from 'vitest';
import { convertFile, readingPlan } from './convert';
import { readZip } from './zip';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOC = 'application/vnd.google-apps.document';
const SECRET = 'Eva Gil, 40.4 N';
const bytes = (text: string) => new TextEncoder().encode(text);
const latin1 = (data: Uint8Array) => Buffer.from(data).toString('latin1');

async function textOf(mimeType: string, data: Uint8Array) {
  const result = await convertFile(mimeType, data);
  if (result.kind !== 'text') throw new Error(result.kind);
  return result;
}
async function imageOf(mimeType: string, data: Uint8Array) {
  const result = await convertFile(mimeType, data);
  if (result.kind !== 'image') throw new Error(result.kind);
  return result;
}

describe('readingPlan', () => {
  it('exports Google files, downloads the rest and refuses unknown types', () => {
    expect(readingPlan(DOC)).toEqual({ exportAs: 'text/markdown', ifTooBig: null });
    expect(readingPlan('application/vnd.google-apps.presentation')).toEqual({
      exportAs: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ifTooBig: 'text/plain',
    });
    expect(readingPlan('application/pdf')).toEqual({ exportAs: null, ifTooBig: null });
    for (const other of ['image/heic', 'video/mp4', 'toString', '']) expect(readingPlan(other)).toBeNull();
  });
});

describe('text', () => {
  it('removes the anchors of the headings, which repeat the names in them', async () => {
    const markdown =
      '[Ana Pérez](#ana-pérez)\r\n\r\n# **Ana Pérez** {#ana-pérez}\r\n\r\nUsa {#esto} y [web](https://example.com/#a)\n';
    expect(await textOf(DOC, bytes(markdown))).toMatchObject({
      text: '[Ana Pérez]\n\n# **Ana Pérez**\n\nUsa {#esto} y [web](https://example.com/#a)\n',
      complete: true,
    });
  });

  it('reads old encodings', async () => {
    expect((await textOf('text/plain', Buffer.from('año', 'latin1'))).text).toBe('año\n');
    expect((await textOf('text/csv', Buffer.from('\ufeffaño', 'utf16le'))).text).toBe('año\n');
    expect((await textOf('application/vnd.google-apps.presentation', bytes('Hola'))).complete).toBe(false);
  });
});

describe('Word', () => {
  it('reads the body only: neither header nor author', async () => {
    const { text } = await textOf(DOCX, createDocx(['Uno & <dos>', '', 'Tres'], SECRET));
    expect(text).toBe('Uno & <dos>\n\nTres\n');
  });

  it('handles tabs, breaks, entities, deleted text and duplicated text boxes', async () => {
    const xml =
      '<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t>a</w:t><w:tab/><w:t>b</w:t><w:br/><w:t>&#233;&#xE9;&raro;</w:t></w:r>' +
      '<w:del><w:r><w:delText>borrado</w:delText></w:r></w:del></w:p>' +
      '<mc:Choice><w:p><w:r><w:t>caja</w:t></w:r></w:p></mc:Choice><mc:Fallback><w:p><w:r><w:t>caja</w:t></w:r></w:p></mc:Fallback>';
    const file = createZip({ 'word/document.xml': xml }, { compress: false });
    expect((await textOf(DOCX, file)).text).toBe('a\tb\néé&raro;\ncaja\n');
  });

  it('fails without throwing on broken files', async () => {
    for (const file of [bytes('no es un zip, aunque sea un poco largo'), createZip({ otro: 'x' }), new Uint8Array()]) {
      expect(await convertFile(DOCX, file)).toEqual({ kind: 'failed' });
    }
  });

  it('stops a zip bomb', () => {
    for (const compress of [true, false]) {
      const [entry] = readZip(createZip({ a: 'x'.repeat(50_000) }, { compress }));
      expect(entry?.read(50_000)).toHaveLength(50_000);
      expect(() => entry?.read(1000)).toThrow();
    }
  });
});

describe('PDF', () => {
  it('extracts the text', async () => {
    const result = await textOf('application/pdf', createPdf(['Comentario del texto', 'La niña lee en su casa.']));
    expect(result.text).toBe('Comentario del texto\nLa niña lee en su casa.\n');
    expect(result.complete).toBe(false);
  });

  it('keeps a scan as it is', async () => {
    const scan = createPdf([]);
    expect(await convertFile('application/pdf', scan)).toEqual({ kind: 'scan', extension: 'pdf', bytes: scan });
    expect(await convertFile('application/pdf', bytes('no es un PDF'))).toEqual({ kind: 'failed' });
  });
});

describe('images', () => {
  it('removes the data of a photo but keeps its rotation', async () => {
    const jpeg = createJpeg(SECRET);
    expect(latin1(jpeg)).toContain(SECRET);
    const { extension, bytes: clean } = await imageOf('image/png', jpeg);
    // El tipo sale del contenido.
    expect(extension).toBe('jpg');
    expect(latin1(clean)).not.toContain('Eva');
    expect(latin1(clean)).toContain('JFIF');
    expect(Buffer.from(clean).subarray(-4).toString('hex')).toBe('1234ffd9');
    const again = await imageOf('image/jpeg', clean);
    expect(Buffer.from(again.bytes).equals(Buffer.from(clean))).toBe(true);
    expect(Buffer.from(clean).toString('hex')).toContain('0112000300000001' + '0006');
  });

  it('drops whatever comes after the photo', async () => {
    const twice = Buffer.concat([createJpeg('x'), createJpeg(SECRET)]);
    expect(latin1((await imageOf('image/jpeg', twice)).bytes)).not.toContain('Eva');
  });

  it('removes the text of a PNG', async () => {
    const chunk = (type: string, data: string) => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(data.length);
      return Buffer.concat([size, Buffer.from(type + data), Buffer.alloc(4)]);
    };
    const head = Buffer.from('89504e470d0a1a0a', 'hex');
    const clean = [head, chunk('IHDR', 'x'.repeat(13)), chunk('IDAT', 'abc'), chunk('IEND', '')];
    const dirty = [...clean.slice(0, 2), chunk('tEXt', SECRET), ...clean.slice(2), Buffer.from(SECRET)];
    const { extension, bytes: result } = await imageOf('image/png', Buffer.concat(dirty));
    expect(extension).toBe('png');
    expect(Buffer.concat(clean).equals(Buffer.from(result))).toBe(true);
    expect(await convertFile('image/png', Buffer.concat(clean.slice(0, 3)))).toEqual({ kind: 'failed' });
  });

  it('removes the EXIF of a WebP and its flag', async () => {
    const chunk = (type: string, data: Buffer) => {
      const size = Buffer.alloc(4);
      size.writeUInt32LE(data.length);
      return Buffer.concat([Buffer.from(type), size, data, Buffer.alloc(data.length % 2)]);
    };
    const flags = Buffer.alloc(10);
    flags[0] = 0x1c;
    const chunks = [chunk('VP8X', flags), chunk('VP8 ', Buffer.from('abc')), chunk('EXIF', Buffer.from(SECRET))];
    const file = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'), ...chunks]);
    const { bytes: result } = await imageOf('image/webp', file);
    expect(latin1(result)).not.toContain('Eva');
    expect(result[20]).toBe(0x10);
    expect(Buffer.from(result).readUInt32LE(4)).toBe(result.length - 8);
  });

  it('fails on anything else', async () => {
    for (const file of ['', 'GIF89a...', 'RIFF1234WEBP']) {
      expect(await convertFile('image/png', bytes(file))).toEqual({ kind: 'failed' });
    }
    expect(await convertFile('image/jpeg', createJpeg('x').slice(0, 60))).toEqual({ kind: 'failed' });
    expect(await convertFile('video/mp4', bytes('x'))).toEqual({ kind: 'failed' });
  });
});
