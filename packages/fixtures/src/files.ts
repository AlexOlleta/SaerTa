// Ficheros inventados mínimos pero válidos: Word, PDF e imágenes con metadatos que hay que quitar.
import { crc32, deflateRawSync, deflateSync } from 'node:zlib';

const u16 = (n: number) => Buffer.from([n & 255, n >>> 8]);
const u32 = (n: number) => Buffer.concat([u16(n & 0xffff), u16(n >>> 16)]);

export function createZip(
  files: Readonly<Record<string, string | Uint8Array>>,
  { compress = true } = {},
): Uint8Array<ArrayBuffer> {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content);
    const data = compress ? deflateRawSync(raw) : raw;
    const info = Buffer.concat([
      u16(20),
      u16(0),
      u16(compress ? 8 : 0),
      u32(0),
      u32(crc32(raw)),
      u32(data.length),
      u32(raw.length),
      u16(Buffer.byteLength(name)),
      u16(0),
    ]);
    const local = Buffer.concat([u32(0x04034b50), info, Buffer.from(name), data]);
    central.push(
      Buffer.concat([u32(0x02014b50), u16(20), info, u16(0), u16(0), u16(0), u32(0), u32(offset), Buffer.from(name)]),
    );
    locals.push(local);
    offset += local.length;
  }
  const index = Buffer.concat(central);
  const end = [u32(0x06054b50), u32(0), u16(locals.length), u16(locals.length), u32(index.length), u32(offset), u16(0)];
  return new Uint8Array(Buffer.concat([...locals, index, ...end]));
}

const escapeXml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

/** PNG de un solo color, que se ve de verdad, con `secret` en su texto. */
export function createPng(width: number, height: number, [r, g, b]: [number, number, number], secret = '') {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  const row = Buffer.concat([Buffer.from([0]), ...Array.from({ length: width }, () => Buffer.from([r, g, b]))]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  const start = Buffer.from('89504e470d0a1a0a', 'hex');
  const parts = [chunk('IHDR', header), chunk('tEXt', Buffer.from(secret)), chunk('IDAT', pixels)];
  return new Uint8Array(Buffer.concat([start, ...parts, chunk('IEND', Buffer.alloc(0))]));
}

/**
 * Word con un párrafo por línea y `author` en el encabezado y las propiedades, como los de verdad. `image` va
 * al final.
 */
export function createDocx(paragraphs: readonly string[], author: string, image?: Uint8Array) {
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(p)}</w:t></w:r></w:p>`).join('');
  const drawing = image ? '<w:p><w:r><w:drawing><a:blip r:embed="rId7"/></w:drawing></w:r></w:p>' : '';
  return createZip({
    'word/document.xml': `<w:document><w:body>${body}${drawing}</w:body></w:document>`,
    ...(image && {
      'word/_rels/document.xml.rels':
        '<Relationships><Relationship Id="rId7" Type="image" Target="media/image1.png"/></Relationships>',
      'word/media/image1.png': image,
    }),
    'word/header1.xml': `<w:hdr><w:p><w:r><w:t>${escapeXml(author)}</w:t></w:r></w:p></w:hdr>`,
    'docProps/core.xml': `<cp:coreProperties><dc:creator>${escapeXml(author)}</dc:creator></cp:coreProperties>`,
  });
}

/** PowerPoint con el XML de cada diapositiva y `author` en las propiedades. `image` es `rId9` en todas. */
export function createPptx(slides: readonly string[], author: string, image?: Uint8Array) {
  const rels = (items: string) => `<Relationships>${items}</Relationships>`;
  // Los ficheros van al revés que las diapositivas: el orden lo da la presentación.
  const file = (i: number) => `slide${slides.length - i}.xml`;
  const parts = slides.flatMap((xml, i) => [
    [`ppt/slides/${file(i)}`, `<p:sld>${xml}</p:sld>`],
    [`ppt/slides/_rels/${file(i)}.rels`, rels(image ? '<Relationship Id="rId9" Target="../media/image1.png"/>' : '')],
  ]);
  return createZip({
    'docProps/core.xml': `<dc:creator>${escapeXml(author)}</dc:creator>`,
    'ppt/presentation.xml': slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join(''),
    'ppt/_rels/presentation.xml.rels': rels(
      slides.map((_, i) => `<Relationship Id="rId${i + 1}" Target="slides/${file(i)}"/>`).join(''),
    ),
    ...Object.fromEntries(parts),
    ...(image && { 'ppt/media/image1.png': image }),
  });
}

/** PDF de una página. Sin líneas, equivale a un escaneo: página sin texto. Solo caracteres de Latin-1. `image`: lado, en
 * píxeles, de una imagen cuadrada que va debajo. */
export function createPdf(lines: readonly string[], image = 0): Uint8Array<ArrayBuffer> {
  const escaped = lines.map((l) => l.replace(/[\\()]/g, '\\$&'));
  const content = `BT /F1 12 Tf 50 750 Td ${escaped.map((l) => `(${l}) Tj 0 -16 Td`).join(' ')} ET${image ? ' q 200 0 0 200 50 300 cm /Im1 Do Q' : ''}`;
  const pixels = '\x0f\x68\x70'.repeat(image * image);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Type /XObject /Subtype /Image /Width ${image} /Height ${image} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${pixels.length} >>\nstream\n${pixels}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(at).padStart(10, '0')} 00000 n \n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, 'latin1'));
}

const segment = (marker: number, data: Buffer) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(data.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, data]);
};

/** Estructura de un JPEG con giro 6 y `secret` en el EXIF y en un comentario. No es una foto que se vea. */
export function createJpeg(secret: string): Uint8Array<ArrayBuffer> {
  const tiff = Buffer.from('49492a0008000000010012010300010000000600000000000000', 'hex');
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
      segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), tiff, Buffer.from(secret)])),
      segment(0xfe, Buffer.from(secret)),
      segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
      Buffer.from([0x12, 0x34, 0xff, 0xd9]),
    ]),
  );
}
