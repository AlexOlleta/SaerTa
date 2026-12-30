import { cleanImage, type ImageExtension } from './images';

// Imágenes que van dentro de un documento. En el texto queda `[imagen 1]`, `[imagen 2]`… en su sitio.
export interface EmbeddedImage {
  extension: ImageExtension;
  bytes: Uint8Array;
}

const MAX_IMAGES = 30;
const MAX_BYTES = 60 * 1024 * 1024;

export function imageCollector() {
  const images: EmbeddedImage[] = [];
  const marks = new Map<string, string>();
  let size = 0;
  let complete = true;

  function save(read: () => Uint8Array | null): string {
    try {
      const bytes = images.length < MAX_IMAGES ? read() : null;
      if (bytes && size + bytes.length <= MAX_BYTES) {
        images.push(cleanImage(bytes));
        size += bytes.length;
        return `[imagen ${images.length}]`;
      }
    } catch {
      // Formato que no se conoce o imagen dañada: se dice que falta.
    }
    complete = false;
    return '[imagen]';
  }
  return {
    images,
    /** `false` si alguna no se ha podido traer. */
    get complete() {
      return complete;
    },
    /** La marca de la imagen `key`; la misma si sale varias veces. */
    mark(key: string, read: () => Uint8Array | null): string {
      const mark = marks.get(key) ?? save(read);
      marks.set(key, mark);
      return mark;
    },
  };
}
