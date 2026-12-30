import { z } from 'zod';
import type { Rubric } from '../classroom/classroom';
import type { ProposalContent } from './correction';

// Lo que contesta la IA, pegado por el docente: entrada externa (ADR 0003).
export const MAX_REPLY = 400_000;
export const MAX_COMMENT = 5000;
const MAX_REASON = 1000;

const text = (max: number) =>
  z
    .string()
    .catch('')
    .transform((s) => s.trim().slice(0, max));
const id = z.union([z.string(), z.number()]).transform((value) => String(value).trim());

const workSchema = z.object({
  codigo: z.string().transform((s) => s.trim()),
  criterios: z.array(z.object({ criterio: id, nivel: id.nullable().catch(null), motivo: text(MAX_REASON) })).catch([]),
  comentario: text(MAX_COMMENT),
  aviso: text(MAX_REASON),
});

export interface ReadProposal {
  code: string;
  content: ProposalContent;
  /** Falta el nivel de algún criterio. */
  incomplete: boolean;
}

export type ReplyResult =
  | { ok: true; proposals: ReadProposal[]; discarded: number }
  /** `json`: no se encuentra; `empty`: no hay nada de esta tarea. */
  | { ok: false; reason: 'json' | 'empty' };

/** El JSON puede ir solo, dentro de un bloque de código o con texto alrededor. */
function findJson(raw: string): unknown {
  for (const [open, close] of ['{}', '[]'] as const) {
    const start = raw.indexOf(open as string);
    const end = raw.lastIndexOf(close as string);
    if (start < 0 || end < start) continue;
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      // Se prueba con la otra forma.
    }
  }
  return null;
}

function worksIn(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (typeof json !== 'object' || json === null) return null;
  const { trabajos } = json as { trabajos?: unknown };
  // Con un solo trabajo, algunas IA devuelven el objeto sin la lista.
  return Array.isArray(trabajos) ? trabajos : [json];
}

/** Solo pasan códigos de `codes` y criterios y niveles de `rubric`. Una nota, si viene, se ignora. */
export function readReply(raw: string, codes: ReadonlySet<string>, rubric: Rubric | null): ReplyResult {
  const works = worksIn(findJson(raw));
  if (!works) return { ok: false, reason: 'json' };
  const proposals = new Map<string, ReadProposal>();
  for (const item of works) {
    const parsed = workSchema.safeParse(item);
    if (!parsed.success) continue;
    const { codigo: code, criterios, comentario: comment, aviso: warning } = parsed.data;
    if (!codes.has(code) || proposals.has(code)) continue;
    const criteria = (rubric?.criteria ?? []).map(({ id: criterionId, levels }) => {
      const said = criterios.find((c) => c.criterio === criterionId);
      const levelId = levels.find((l) => l.id === said?.nivel)?.id ?? null;
      return { criterionId, levelId, reason: said?.motivo ?? '' };
    });
    if (!comment && !warning && criteria.every((c) => c.levelId === null && !c.reason)) continue;
    const incomplete = criteria.some((c) => c.levelId === null);
    proposals.set(code, { code, content: { criteria, comment, warning }, incomplete });
  }
  if (proposals.size === 0) return { ok: false, reason: 'empty' };
  return { ok: true, proposals: [...proposals.values()], discarded: works.length - proposals.size };
}
