// Quita los metadatos (ubicación, cámara, autor) copiando solo los trozos necesarios para ver la imagen.

const ascii = (b: Buffer, from: number, to: number) => b.toString('latin1', from, to);
const view = (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Giro de la foto (1-8) en el bloque EXIF, o `null`. */
function orientation(exif: Buffer): number | null {
  if (ascii(exif, 0, 6) !== 'Exif\0\0' || exif.length < 14) return null;
  const tiff = exif.subarray(6);
  const little = ascii(tiff, 0, 2) === 'II';
  const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const ifd = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (ifd + 2 > tiff.length) return null;
  const count = u16(ifd);
  for (let i = 0, at = ifd + 2; i < count && at + 12 <= tiff.length; i++, at += 12) {
    if (u16(at) === 0x0112) return u16(at + 8);
  }
  return null;
}

/** EXIF mínimo, solo con el giro: sin él, muchas fotos de móvil saldrían tumbadas. */
function orientationBlock(value: number): Buffer {
  const block = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010000000000000000', 'hex');
  block.writeUInt16BE(value, 28);
  return block;
}

function cleanJpeg(b: Buffer): Buffer {
  const out = [b.subarray(0, 2)];
  let at = 2;
  let rotation: number | null = null;
  const kept: Buffer[] = [];
  while (at < b.length) {
    if (b[at] !== 0xff) throw new Error('jpeg: dañado');
    const marker = b[at + 1] as number;
    if (marker === 0xff) {
      at++;
      continue;
    }
    const end = at + 2 + b.readUInt16BE(at + 2);
    // Desde aquí, la imagen. Tras su final puede haber otra foto o un vídeo con sus propios datos.
    if (marker === 0xda) {
      const eoi = b.lastIndexOf(Buffer.from([0xff, 0xd9]));
      const next = b.indexOf(Buffer.from([0xff, 0xd9, 0xff, 0xd8]), end);
      const stop = next >= 0 ? next : eoi;
      if (stop < end) throw new Error('jpeg: incompleto');
      kept.push(b.subarray(at, stop + 2));
      break;
    }
    const isMetadata = (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2 && marker !== 0xee) || marker === 0xfe;
    // APP2 solo si es el perfil de color; APP14 dice cómo leer los colores.
    const isProfile = marker !== 0xe2 || ascii(b, at + 4, at + 15) === 'ICC_PROFILE';
    if (marker === 0xe1) rotation ??= orientation(b.subarray(at + 4, end));
    if (!isMetadata && isProfile) kept.push(b.subarray(at, end));
    at = end;
  }
  if (rotation && rotation > 1 && rotation <= 8) out.push(orientationBlock(rotation));
  return Buffer.concat([...out, ...kept]);
}

const PNG_KEPT = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'pHYs']);

function cleanPng(b: Buffer): Buffer {
  const out = [b.subarray(0, 8)];
  for (let at = 8; at < b.length; ) {
    const type = ascii(b, at + 4, at + 8);
    const end = at + 12 + b.readUInt32BE(at);
    if (end > b.length) throw new Error('png: dañado');
    if (PNG_KEPT.has(type)) out.push(b.subarray(at, end));
    if (type === 'IEND') return Buffer.concat(out);
    at = end;
  }
  throw new Error('png: incompleto');
}

const WEBP_KEPT = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function cleanWebp(b: Buffer): Buffer {
  const chunks: Buffer[] = [];
  for (let at = 12; at + 8 <= b.length; ) {
    const type = ascii(b, at, at + 4);
    const size = b.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (at + 8 + size > b.length) throw new Error('webp: dañado');
    if (WEBP_KEPT.has(type)) {
      const chunk = Buffer.from(b.subarray(at, end));
      // Las marcas de "lleva EXIF" y "lleva XMP" ya no son ciertas.
      if (type === 'VP8X') chunk.writeUInt8(chunk.readUInt8(8) & ~0x0c, 8);
      chunks.push(chunk);
    }
    at = end;
  }
  if (chunks.length === 0) throw new Error('webp: sin imagen');
  const body = Buffer.concat(chunks);
  const header = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([header, body]);
}

export type ImageExtension = 'jpg' | 'png' | 'webp';

/** La imagen sin metadatos. El tipo sale del contenido, no de lo que diga Drive. Lanza si no la entiende. */
export function cleanImage(bytes: Uint8Array): { extension: ImageExtension; bytes: Uint8Array } {
  const b = view(bytes);
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) return { extension: 'jpg', bytes: cleanJpeg(b) };
  if (ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n') return { extension: 'png', bytes: cleanPng(b) };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return { extension: 'webp', bytes: cleanWebp(b) };
  throw new Error('imagen: formato no admitido');
}
