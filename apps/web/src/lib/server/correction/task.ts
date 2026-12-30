// Los trabajos de una tarea con su corrección (docs/specs/fase-3.md).
import { hasWork } from '@saerta/domain';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { mediaType } from '#lib/server/downloads/view.ts';
import { type CorrectionDeps, loadCorrections, resubmitted } from './load';
import { taskProgress } from './progress';

/** Trabajos marcados al entrar: con muchos a la vez, la IA corrige peor. */
const SUGGESTED = 5;

export async function loadCorrectionPage(deps: CorrectionDeps, request: TaskRequest) {
  const loaded = await loadCorrections(deps, request);
  const { course, work, rubric, submissions, task, rows, of } = loaded;
  let suggested = 0;
  const all = rows.map((row) => {
    const { proposal, validation } = of(row);
    const state = validation ? ('validated' as const) : proposal ? ('proposed' as const) : ('pending' as const);
    const canPrepare = row.files.length > 0 && !validation;
    const selected = canPrepare && !proposal && suggested < SUGGESTED && ++suggested > 0;
    const { code, name, notes, reviewed, punctuality, byHand, originals, answer } = row;
    const again = resubmitted(loaded, row);
    return {
      code,
      name,
      byHand,
      notes,
      reviewed,
      punctuality,
      originals,
      answer,
      // `upload`: foto o PDF escaneado, que se sube a la IA aparte. El nombre lleva el código, no el del alumno.
      files: row.files.map((file) => ({ name: file, upload: mediaType(file) !== null })),
      state,
      grade: validation?.grade ?? null,
      canPrepare,
      selected,
      resubmitted: again,
    };
  });
  const kept = new Set(rows.filter((r) => r.kept).map((r) => r.submissionId));
  const rubricPoints = rubric.status === 'ok' ? rubric.maxPoints : null;
  return {
    course,
    progress: taskProgress(loaded),
    work: { id: work.id, title: work.title, maxPoints: work.maxPoints },
    rubric: { status: rubric.status, points: rubricPoints },
    // En los trabajos descargados el nombre no se enseña ni se envía a la página.
    works: all
      .filter((w) => !w.byHand)
      .map(({ name: _name, byHand: _byHand, originals: _originals, answer: _answer, ...work }) => work),
    byHand: all
      .filter((w) => w.byHand)
      .map(({ code, name, punctuality, originals, answer, state, grade, resubmitted }) => ({
        code,
        name,
        punctuality,
        // También lo adjunto sin entregar: se abre en Drive, no se descarga.
        originals,
        answer,
        state,
        grade,
        resubmitted,
      })),
    notDownloaded: submissions.filter((s) => s.status === 'turnedIn' && hasWork(s) && !kept.has(s.id)).length,
    guidance: task ? await deps.corrections.guidance(task) : '',
    hasCorrections: rows.some((r) => of(r).proposal || of(r).validation),
    folder: task && rows.some((r) => r.files.some((f) => mediaType(f))) ? deps.store.folder(task.number) : null,
  };
}

/** Borra propuestas, validaciones e instrucciones para la IA de la tarea. Los trabajos descargados y sus códigos se quedan. */
export async function clearCorrections(
  { classroom, store, corrections }: CorrectionDeps,
  { accessToken, owner, courseId, workId }: TaskRequest,
): Promise<void> {
  const course = await classroom.getCourse(accessToken, courseId);
  const task = await store.find({ owner, courseId: course.id, workId });
  if (task) await corrections.clear(task);
}
