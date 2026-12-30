import type { TextContent } from './convert';
import { imageCollector } from './embedded';
import { decodeXml, imageId, MAX_IMAGE, readXml, relatedEntries } from './ooxml';
import { readZip } from './zip';

const PRESENTATION = 'ppt/presentation.xml';
/** Tablas, fórmulas, gráficos, vídeos, flechas y formas: del texto solo no se entienden. */
const NOT_TEXT =
  /<(?:a:tbl|m:oMath|c:chart|dgm:relIds|p:oleObj|p:cxnSp|a:custGeom|a:videoFile|a:audioFile)[\s/>]|<a:prstGeom\s[^>]*prst="(?!rect"|roundRect")/;

/**
 * Texto e imágenes de las diapositivas, en su orden. No se leen las propiedades, las plantillas ni las notas
 * del orador.
 */
export function readPptx(bytes: Uint8Array): TextContent {
  const entries = readZip(bytes);
  const presentation = readXml(entries, PRESENTATION);
  if (presentation === null) throw new Error('pptx: sin contenido');
  const slideOf = relatedEntries(entries, PRESENTATION);
  const collector = imageCollector();
  const slides: string[] = [];
  let complete = true;
  for (const [tag] of presentation.matchAll(/<p:sldId\s[^>]*>/g)) {
    const slide = slideOf(imageId(tag) ?? '');
    const xml = slide && readXml(entries, slide.name);
    if (!xml) throw new Error('pptx: falta una diapositiva');
    const imageOf = relatedEntries(entries, slide.name);
    let text = '';
    let fallback = 0;
    const parts = xml.matchAll(/<(\/?)(mc:Fallback|p:pic|a:p|a:br|a:t|a:blip)(?=[\s/>])[^>]*>([^<]*)/g);
    for (const [part, closing, name, content = ''] of parts) {
      if (name === 'mc:Fallback') fallback += closing ? -1 : part.includes('/>') ? 0 : 1;
      if (fallback > 0) continue;
      if (name === 'a:t') text += closing ? '' : decodeXml(content);
      else if (name === 'a:p' || name === 'p:pic') text += closing ? '\n' : '';
      else if (name === 'a:br') text += closing ? '' : '\n';
      else if (name === 'a:blip' && !closing) {
        // La misma imagen puede salir en varias diapositivas, con otro identificador en cada una.
        const image = imageOf(imageId(part) ?? '');
        text += collector.mark(image?.name ?? `${slide.name} ${part}`, () => image?.read(MAX_IMAGE) ?? null);
      }
    }
    slides.push(text.trim());
    complete &&= !NOT_TEXT.test(xml);
  }
  return { text: slides.join('\n\n'), images: collector.images, complete: complete && collector.complete };
}
