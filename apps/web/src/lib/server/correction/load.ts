// Las entregas de una tarea con lo que hay guardado de su corrección.
import type { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type Correction, emptyCorrection } from '@saerta/domain';
import type { ClassroomClient } from '@saerta/integrations';
import { loadRubric } from '#lib/server/classroom/pages.ts';
import { loadTaskRows, type TaskRequest, type TaskRows } from '#lib/server/downloads/page.ts';

export interface CorrectionDeps {
  classroom: ClassroomClient;
  store: FileDownloadStore;
  corrections: FileCorrectionStore;
  now: () => Date;
}

const collator = new Intl.Collator('es');
type Row = TaskRows['rows'][number];

export async function loadCorrections(deps: CorrectionDeps, request: TaskRequest) {
  return withCorrections(deps, request, await loadTaskRows(deps, request));
}

/** Las filas ya leídas, con lo guardado de cada una. */
export async function withCorrections(
  { classroom, corrections }: Pick<CorrectionDeps, 'classroom' | 'corrections'>,
  request: TaskRequest,
  base: TaskRows,
) {
  const [rubric, saved] = await Promise.all([
    loadRubric(classroom, request.accessToken, base.course.id, base.work.id),
    base.task ? corrections.read(base.task) : new Map<string, Correction>(),
  ]);
  const of = (row: Pick<Row, 'submissionId'>): Correction =>
    saved.get(row.submissionId) ?? emptyCorrection(row.submissionId);
  const rows = base.rows.flatMap((row) => {
    const { proposal, validation } = of(row);
    // Lo ya corregido no se pierde de vista aunque no haya descarga.
    const byHand = row.files.length === 0 && (!row.hasWork || (!row.kept && !!(proposal || validation)));
    return byHand || row.kept ? [{ ...row, byHand }] : [];
  });
  /** De todas las entregas, también las que aquí no se corrigen. */
  const codes = new Map(base.rows.map((r) => [r.submissionId, r.code]));
  // A mano, al final y por nombre: ahí no hay trabajo que mirar.
  const hand = rows.filter((r) => r.byHand).sort((a, b) => collator.compare(a.sortName, b.sortName));
  return { ...base, rows: [...rows.filter((r) => !r.byHand), ...hand], rubric, of, codes };
}
export type LoadedCorrections = Awaited<ReturnType<typeof withCorrections>>;

/** Entregó después de descargar o de corregir: lo guardado ya no es su último trabajo. */
export function resubmitted({ task, of }: LoadedCorrections, row: Row): boolean {
  const { proposal, validation } = of(row);
  const times = [task?.downloadedAt, proposal?.at, validation?.at];
  return times.some((time) => time && row.turnedInAt && row.turnedInAt > time);
}
