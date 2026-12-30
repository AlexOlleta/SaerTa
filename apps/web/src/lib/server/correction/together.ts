// La misma nota o el mismo comentario para varios de «Corregir a mano» (docs/specs/fase-3.md).
import { readPoints } from '@saerta/domain';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { type CorrectionDeps, loadCorrections, resubmitted } from './load';
import { readComment, withValidation } from './review';

export interface TogetherInput {
  codes: readonly string[];
  /** Tal como se escriben; vacío, se queda lo que hubiera. */
  grade: string;
  comment: string;
}
export type TogetherResult =
  /** `skipped`: elegidos que ya no están en la lista o han entregado algo después. */
  { ok: true; count: number; skipped: number } | { ok: false; reason: 'none' | 'empty' | 'grade' | 'comment' | 'code' };

/** Solo a quien no tiene ningún trabajo que mirar: los demás se validan de uno en uno (ADR 0003). */
export async function validateTogether(
  deps: CorrectionDeps,
  request: TaskRequest,
  input: TogetherInput,
): Promise<TogetherResult> {
  const loaded = await loadCorrections(deps, request);
  const { work, task, rows } = loaded;
  const codes = new Set(input.codes);
  const chosen = rows.filter((r) => codes.has(r.code) && r.byHand && !resubmitted(loaded, r));
  if (!task || chosen.length === 0) return { ok: false, reason: 'none' };

  const grade = readPoints(input.grade, work.maxPoints);
  if (grade === undefined) return { ok: false, reason: 'grade' };
  const read = readComment(input.comment);
  if (!read.ok) return read;
  const { comment } = read;
  if (grade === null && comment === '') return { ok: false, reason: 'empty' };

  const at = deps.now();
  const given = new Map(chosen.map((r) => [r.submissionId, r.given]));
  await deps.corrections.change(
    task,
    chosen.map((r) => r.submissionId),
    (current) => {
      const before = current.validation ?? { levels: [], grade: null, manualGrade: false, comment: '' };
      // Una nota nueva sustituye a la de la rúbrica, con sus niveles.
      const graded = grade === null ? before : { ...before, levels: [], grade, manualGrade: true };
      const validation = { ...graded, comment: comment || before.comment, at };
      return withValidation(current, validation, given.get(current.submissionId) ?? null);
    },
  );
  return { ok: true, count: chosen.length, skipped: codes.size - chosen.length };
}
