// Qué recibe cada alumno al publicar y devolver (docs/specs/fase-4c.md).
import { z } from 'zod';
import { submissionKey } from '../classroom/submission-key';
import type { Match } from './compare';
import type { Correction } from './correction';
import { extensionCriterionSchema, points } from './extension';

export const sendingChoices = ['both', 'comment', 'grade'] as const;
export type SendingChoice = (typeof sendingChoices)[number];

export interface Sendable {
  /** `doubt`: se intentó publicar y no se sabe si salió. `passed`: el docente dice que lo llevó él. */
  comment: 'none' | 'ready' | 'sent' | 'doubt' | 'passed';
  /** `unplaced`: lo validado y lo que hay en Classroom no coinciden todavía. */
  grade: 'none' | 'ready' | 'returned' | 'unplaced';
  /** Hay una entrega posterior a la corrección. */
  resubmitted: boolean;
}
export type Shipping =
  | { ok: true; comment: boolean; grade: boolean }
  | { ok: false; reason: 'nothing' | 'doubt' | 'unplaced' | 'resubmitted' };

/** El mismo comentario no sale dos veces. Uno nuevo, sí: el docente ha vuelto a validar. */
export function commentState({ validation, published, passedAt }: Correction): Sendable['comment'] {
  if (published && !published.sure) return 'doubt';
  if (!validation?.comment) return 'none';
  if (published?.comment === validation.comment) return 'sent';
  return passedAt && passedAt >= validation.at ? 'passed' : 'ready';
}

export interface ShownComment {
  text: string;
  state: Exclude<Sendable['comment'], 'none'>;
}

/** El comentario de una entrega y en qué está. Si no hay uno validado, el último que se publicó. */
export function shownComment(correction: Correction): ShownComment | null {
  const { validation, published } = correction;
  if (!validation?.comment) {
    return published?.comment ? { text: published.comment, state: published.sure ? 'sent' : 'doubt' } : null;
  }
  const state = commentState(correction);
  return state === 'none' ? null : { text: validation.comment, state };
}

export function gradeState(work: {
  grade: number | null;
  returned: boolean;
  /** Se conoce la rúbrica y no ha cambiado. */
  clear: boolean;
  matches: Match[];
}): Sendable['grade'] {
  if (work.grade === null) return 'none';
  if (work.returned) return 'returned';
  return work.clear && work.matches.every((m) => m === 'same') ? 'ready' : 'unplaced';
}

/** Nunca sale la mitad de lo elegido: si algo de lo que tiene no puede salir, no sale nada. */
export function shipping({ comment, grade, resubmitted }: Sendable, choice: SendingChoice): Shipping {
  const [withComment, withGrade] = [choice !== 'grade', choice !== 'comment'];
  const send = { comment: withComment && comment === 'ready', grade: withGrade && grade === 'ready' };
  if (withComment && comment === 'doubt') return { ok: false, reason: 'doubt' };
  if (withGrade && grade === 'unplaced') return { ok: false, reason: 'unplaced' };
  if (!send.comment && !send.grade) return { ok: false, reason: 'nothing' };
  return resubmitted ? { ok: false, reason: 'resubmitted' } : { ok: true, ...send };
}

/** Dónde está un trabajo de camino al alumno. `check`: antes tiene que mirarlo el docente. */
export type Phase = 'check' | 'draft' | 'ready' | 'done';

/** Una sola fase por trabajo (docs/specs/fase-4.md, "Fases"). `alert`: hay otro motivo para mirarlo. */
export function phaseOf(
  { comment, grade, resubmitted }: Sendable,
  { matches, returned, alert }: { matches: readonly Match[]; returned: boolean; alert: boolean },
): Phase {
  if (alert || resubmitted || comment === 'doubt') return 'check';
  // Lo ya devuelto no se vuelve a poner en borrador: se arregla a mano.
  if (matches.some((m) => m === 'different' || m === 'missing')) return returned ? 'check' : 'draft';
  if (grade === 'unplaced') return 'draft';
  return comment === 'ready' || grade === 'ready' ? 'ready' : 'done';
}

/** Lo que la app entrega a la extensión para enviar a un alumno. */
export const shipmentSchema = z
  .object({
    key: z.string(),
    link: z.string(),
    name: z.string().trim().min(1),
    /** Qué validación es: vuelve con el resultado. */
    version: z.string().min(1),
    /** Había entregado al repasarlo. Si no, y ahora sí, el comentario ya no vale. */
    turnedIn: z.boolean(),
    comment: z.string().trim().min(1).nullable(),
    grade: z.object({ criteria: z.array(extensionCriterionSchema), grade: points, maxPoints: points }).nullable(),
  })
  .refine((s) => submissionKey(s.link) === s.key)
  .refine((s) => s.comment !== null || s.grade !== null);
export type Shipment = z.infer<typeof shipmentSchema>;
export const shipmentsSchema = z
  .array(shipmentSchema)
  .min(1)
  .max(500)
  .refine((all) => new Set(all.map((s) => s.key)).size === all.length);

/** Un envío a una hora: lo que la app entrega a la extensión. */
export const plannedSchema = z.object({ id: z.uuid(), at: z.iso.datetime(), works: shipmentsSchema });
export type Planned = z.infer<typeof plannedSchema>;
/** Lo que contesta la app a la hora: qué entregas siguen como se repasaron. */
export const standingSchema = z.object({ standing: z.array(z.object({ key: z.string(), version: z.string() })) });

/** Lo que la extensión anota de cada comentario, hasta que la app lo guarda. Sin nombre ni texto. */
export const commentNoteSchema = z.object({
  key: z.string(),
  version: z.string(),
  state: z.enum(['published', 'doubt']),
});
export type CommentNote = z.infer<typeof commentNoteSchema>;
export const commentNotesSchema = z.array(commentNoteSchema).max(5000);
