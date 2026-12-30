import type { TextContent } from './convert';
import { imageCollector } from './embedded';
import { decodeXml, imageId, MAX_IMAGE, readXml, relatedEntries } from './ooxml';
import { readZip } from './zip';

const BODY = 'word/document.xml';
/** Tablas, fórmulas, objetos, gráficos y formas: del texto solo no se entienden. */
const NOT_TEXT = /<(?:w:tbl|m:oMath|w:object|c:chart|dgm:relIds|wps:wsp)[\s/>]/;

/**
 * Texto del cuerpo de un .docx, un párrafo por línea. Encabezados, pies y propiedades no se leen: ahí
 * suele ir el nombre. Las imágenes van aparte, con una marca en su sitio. Lo borrado con control de
 * cambios (`w:delText`) tampoco sale.
 */
export function readDocx(bytes: Uint8Array): TextContent {
  const entries = readZip(bytes);
  const imageOf = relatedEntries(entries, BODY);
  const collector = imageCollector();
  const xml = readXml(entries, BODY);
  if (xml === null) throw new Error('docx: sin contenido');
  let text = '';
  // Los cuadros de texto van dos veces: la copia para versiones antiguas se salta.
  let fallback = 0;
  const parts = xml.matchAll(
    /<(\/?)(mc:Fallback|w:p|w:tab|w:br|w:cr|w:tc|w:t|m:t|a:blip|v:imagedata)(?=[\s/>])[^>]*>([^<]*)/g,
  );
  for (const [tag, closing, name, content = ''] of parts) {
    if (name === 'mc:Fallback') fallback += closing ? -1 : tag.includes('/>') ? 0 : 1;
    if (fallback > 0) continue;
    if (name === 'w:t' || name === 'm:t') text += closing ? '' : decodeXml(content);
    else if (name === 'w:p') text += closing ? '\n' : '';
    else if (name === 'w:br' || name === 'w:cr') text += '\n';
    else if (name === 'a:blip' || name === 'v:imagedata') {
      const id = imageId(tag);
      if (id) text += collector.mark(id, () => imageOf(id)?.read(MAX_IMAGE) ?? null);
    }
    // Dentro de `w:tabs` también hay `w:tab`, pero definen posiciones (`w:val`) y no son texto.
    else if (name === 'w:tab' && !tag.includes('w:val')) text += '\t';
  }
  return { text, images: collector.images, complete: collector.complete && !NOT_TEXT.test(xml) };
}
