import { inflateRawSync } from 'node:zlib';

// Lector mínimo de ZIP para los .docx: índice central, sin cifrar, métodos 0 y 8.
const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_ENTRIES = 5000;

export interface ZipEntry {
  name: string;
  /** Contenido; lanza si pasa de `maxBytes` descomprimido. */
  read(maxBytes: number): Uint8Array;
}

export function readZip(bytes: Uint8Array): ZipEntry[] {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = zip.length - 22;
  const lowest = Math.max(0, end - 0xffff);
  while (end >= lowest && zip.readUInt32LE(end) !== END) end--;
  if (end < lowest) throw new Error('zip: sin índice');
  const count = zip.readUInt16LE(end + 10);
  if (count > MAX_ENTRIES) throw new Error('zip: demasiadas entradas');
  const entries: ZipEntry[] = [];
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== CENTRAL) throw new Error('zip: índice dañado');
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    entries.push({
      name,
      read(maxBytes) {
        if (zip.readUInt32LE(local) !== LOCAL) throw new Error('zip: entrada dañada');
        const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
        const data = zip.subarray(start, start + size);
        if (method === 8) return inflateRawSync(data, { maxOutputLength: maxBytes });
        if (method !== 0 || data.length > maxBytes) throw new Error('zip: entrada no admitida');
        return data;
      },
    });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return entries;
}
