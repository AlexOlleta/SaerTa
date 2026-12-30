// Publicar el comentario y devolver (docs/specs/fase-4c.md). Lo hace la extensión: aquí se decide qué puede
// salir, con lo que hay en Classroom en ese momento, y se anota lo que ha salido.
import {
  type CommentNote,
  type SendingChoice,
  type Shipment,
  shipmentSchema,
  shipping,
  submissionKey,
} from '@saerta/domain';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { loadHandoverPage } from './handover';
import { type CorrectionDeps, loadCorrections } from './load';

export interface Chosen {
  code: string;
  /** La validación, o el borrador de Classroom, que el docente ha repasado. */
  version: string;
}

/** Todo o nada. `null`: algo ya no es lo que el docente ha repasado, y no se envía nada. */
export async function prepareSending(
  deps: CorrectionDeps,
  request: TaskRequest,
  choice: SendingChoice,
  chosen: readonly Chosen[],
): Promise<Shipment[] | null> {
  const { works, drafts, work } = await loadHandoverPage(deps, request);
  const versions = new Map(chosen.map((c) => [c.code, c.version]));
  const wanted = [...works, ...drafts].filter((w) => versions.get(w.code) === w.version);
  if (wanted.length === 0 || wanted.length !== versions.size) return null;
  const shipments: Shipment[] = [];
  for (const { link, name, version, comment, grade, criteria, sendable, turnedIn } of wanted) {
    const what = shipping(sendable, choice);
    const parsed = shipmentSchema.safeParse({
      key: submissionKey(link ?? ''),
      link,
      name,
      version,
      turnedIn,
      comment: what.ok && what.comment ? comment : null,
      grade: what.ok && what.grade ? { criteria, grade, maxPoints: work.maxPoints } : null,
    });
    if (!what.ok || !parsed.success) return null;
    shipments.push(parsed.data);
  }
  return shipments;
}

/** Guarda lo que cuenta la extensión. Devuelve las claves guardadas: las de otra tarea no se tocan. */
export async function recordNotes(
  deps: CorrectionDeps,
  request: TaskRequest,
  notes: readonly CommentNote[],
): Promise<string[]> {
  const { task, rows } = await loadCorrections(deps, request);
  if (!task) return [];
  const byKey = new Map(notes.map((n) => [n.key, n]));
  const known = new Map(
    rows.flatMap((row) => {
      const note = byKey.get(submissionKey(row.link ?? '') ?? '');
      return note ? [[row.submissionId, note] as const] : [];
    }),
  );
  if (known.size === 0) return [];
  await deps.corrections.change(task, [...known.keys()], (current) => {
    const note = known.get(current.submissionId);
    const { validation } = current;
    const comment = validation?.at.toISOString() === note?.version ? (validation?.comment ?? null) : null;
    return { ...current, published: { at: deps.now(), comment, sure: note?.state === 'published' } };
  });
  return [...known.values()].map((n) => n.key);
}

/** El docente ha mirado en Classroom si el comentario dudoso salió. `false`: no existe o no había duda. */
export async function settleDoubt(
  deps: CorrectionDeps,
  request: TaskRequest,
  code: string,
  published: boolean,
): Promise<boolean> {
  const { task, rows } = await loadCorrections(deps, request);
  const row = rows.find((r) => r.code === code);
  if (!task || !row) return false;
  let settled = false;
  await deps.corrections.change(task, [row.submissionId], (current) => {
    if (!current.published || current.published.sure) return current;
    settled = true;
    return { ...current, published: published ? { ...current.published, sure: true } : null };
  });
  return settled;
}
