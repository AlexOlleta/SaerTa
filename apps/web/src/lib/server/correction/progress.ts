// Por dónde va la corrección de una tarea (docs/specs/fase-3.md).
import { type CorrectionProgress, type CorrectionStepId, correctionProgress, hasWork } from '@saerta/domain';
import { assignCodes, type DownloadDeps, type DownloadResult } from '#lib/server/downloads/download.ts';
import { downloadView, loadTaskRows, needsReview, type TaskRequest } from '#lib/server/downloads/page.ts';
import { handedWorks } from './handed';
import { type CorrectionDeps, type LoadedCorrections, loadCorrections, withCorrections } from './load';

export function taskProgress(loaded: LoadedCorrections): CorrectionProgress {
  const { submissions, rows, of } = loaded;
  const kept = new Set(rows.filter((r) => r.kept).map((r) => r.submissionId));
  const turnedIn = new Set(submissions.filter((s) => s.status === 'turnedIn').map((s) => s.id));
  const validated = rows.filter((r) => of(r).validation);
  return correctionProgress({
    withWork: submissions.some(hasWork),
    withoutWork: submissions.some((s) => !hasWork(s)),
    toDownload: submissions.filter((s) => turnedIn.has(s.id) && hasWork(s) && !kept.has(s.id)).length,
    downloaded: kept.size,
    toReview: rows.filter((r) => r.kept && !of(r).validation && needsReview(r)).length,
    // A quien no ha entregado se le puede poner nota, pero no hace falta para seguir.
    toValidate: rows.filter((r) => !of(r).validation && (!r.byHand || turnedIn.has(r.submissionId))).length,
    validated: validated.length,
    passed: handedWorks(loaded).filter((w) => w.state === 'sent').length,
  });
}

/** La pantalla de descarga, con los pasos. */
export async function loadDownloadStep(deps: CorrectionDeps, request: TaskRequest) {
  const base = await loadTaskRows(deps, request);
  return { ...downloadView(deps.store, base), progress: taskProgress(await withCorrections(deps, request, base)) };
}

/** Reparte los códigos que falten y dice en qué paso se quedó. */
export async function resumeCorrection(
  deps: CorrectionDeps & Pick<DownloadDeps, 'randomInt'>,
  request: TaskRequest,
): Promise<{ ok: true; step: CorrectionStepId } | Extract<DownloadResult, { ok: false }>> {
  const assigned = await assignCodes(deps, request);
  if (!assigned.ok) return assigned;
  return { ok: true, step: taskProgress(await loadCorrections(deps, request)).current };
}
