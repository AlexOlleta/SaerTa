import { createHash } from 'node:crypto';
import { extractImages, extractText, getDocumentProxy } from 'unpdf';
import type { TextContent } from './convert';
import { imageCollector } from './embedded';

/** Menos letras por página que estas: es un escaneo, aunque lleve algún número suelto. */
const MIN_LETTERS_PER_PAGE = 20;
/** Más pequeñas son adornos: viñetas, líneas o iconos. */
const MIN_SIDE = 32;
/** Una imagen mayor, en píxeles, no se abre: un PDF pequeño podría llenar la memoria. */
const MAX_PIXELS = 40_000_000;

/**
 * Texto de un PDF con las imágenes de cada página detrás del suyo, o `null` si no tiene texto (escaneado).
 * Lanza si está dañado o con contraseña. Nunca está completo: tablas, fórmulas y dibujos se pierden.
 */
export async function readPdf(bytes: Uint8Array): Promise<TextContent | null> {
  // Se pasa una copia: el lector se queda con la memoria que recibe.
  const pdf = await getDocumentProxy(bytes.slice(), { maxImageSize: MAX_PIXELS });
  try {
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const letters = text.join('').match(/\p{L}/gu)?.length ?? 0;
    if (letters < MIN_LETTERS_PER_PAGE * totalPages) return null;
    const collector = imageCollector();
    const pages: string[] = [];
    for (const [index, page] of text.entries()) {
      // Al llegar al límite de imágenes no se abren más. Una página con imágenes dañadas no quita el texto.
      const found = collector.complete ? await extractImages(pdf, index + 1, { format: 'png' }).catch(() => []) : [];
      const marks = found
        .filter((image) => Math.min(image.width, image.height) >= MIN_SIDE)
        .map(({ data }) => collector.mark(createHash('sha256').update(data).digest('hex'), () => data));
      pages.push([page, ...new Set(marks)].join('\n'));
    }
    return { text: pages.join('\n\n'), images: collector.images, complete: false };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
