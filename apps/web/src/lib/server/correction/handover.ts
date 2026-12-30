// Pasar a Classroom lo validado (docs/specs/fase-4.md). La app no escribe allí: enseña, copia y comprueba.
import { type ExtensionWork, extensionWorkSchema, submissionKey } from '@saerta/domain';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { draftWorks } from './drafts';
import { handedWorks } from './handed';
import { type CorrectionDeps, loadCorrections } from './load';
import { taskProgress } from './progress';

type Handed = ReturnType<typeof handedWorks>[number];

/** De lo que falta por poner en borrador, lo que puede rellenar la extensión. Lo demás va a mano. */
function forExtension(works: Handed[], maxPoints: number | null, readable: boolean) {
  const extension: ExtensionWork[] = [];
  const byHand: string[] = [];
  for (const work of works) {
    const { name, link, grade, criteria } = work;
    if (work.phase !== 'draft') continue;
    const key = submissionKey(link ?? '');
    const parsed = extensionWorkSchema.safeParse({ key, link, name, criteria, grade, maxPoints });
    if (readable && parsed.success) extension.push(parsed.data);
    else byHand.push(work.code);
  }
  return { extension, byHand };
}

export async function loadHandoverPage(deps: CorrectionDeps, request: TaskRequest) {
  const loaded = await loadCorrections(deps, request);
  const { course, work, rubric, rows, of } = loaded;
  const works = handedWorks(loaded);
  const drafts = draftWorks(loaded);
  const saved = loaded.task && (await deps.corrections.schedule(loaded.task));
  // Lo ya enviado, validado otra vez o llevado a mano sale solo de lo programado.
  const items = new Map(saved?.items.map((i) => [i.submissionId, i]));
  const codes = [...works, ...drafts].flatMap((w) => {
    const item = items.get(w.submissionId);
    const byHand = w.sendable.comment === 'passed' && item?.comment !== false;
    return saved && item?.version === w.version && w.ships[saved.choice].ok && !byHand ? [w.code] : [];
  });
  const schedule =
    saved && codes.length > 0 ? { id: saved.id, at: saved.at.toISOString(), choice: saved.choice, codes } : null;
  return {
    course,
    progress: taskProgress(loaded),
    work: { id: work.id, title: work.title, maxPoints: work.maxPoints },
    schedule,
    rubricUnavailable: rubric.status === 'unavailable',
    /** Clase y tarea en la dirección de Classroom: para saber si una tanda es de aquí. */
    taskKey: submissionKey(loaded.submissions[0]?.link ?? '')?.replace(/\/[^/]*$/, '') ?? null,
    works,
    /** Notas puestas en Classroom, sin validar aquí. */
    drafts,
    ...forExtension(works, work.maxPoints, rubric.status !== 'unavailable'),
    notValidated: rows.filter((r) => !r.byHand && !of(r).validation).length,
  };
}

/** `false`: ya no está validado, o se ha cambiado desde que se copió. `null`: no existe. */
export async function markPassed(
  deps: CorrectionDeps,
  request: TaskRequest,
  code: string,
  version: string,
): Promise<boolean | null> {
  const { task, rows } = await loadCorrections(deps, request);
  const row = rows.find((r) => r.code === code);
  if (!task || !row) return null;
  let marked = false;
  await deps.corrections.change(task, [row.submissionId], (current) => {
    if (current.validation?.at.toISOString() !== version) return current;
    marked = true;
    return { ...current, passedAt: deps.now() };
  });
  return marked;
}

/** Vuelve a la lista de pendientes. `false` si no existe. */
export async function unmarkPassed(deps: CorrectionDeps, request: TaskRequest, code: string): Promise<boolean> {
  const { task, rows } = await loadCorrections(deps, request);
  const row = rows.find((r) => r.code === code);
  if (!task || !row) return false;
  await deps.corrections.change(task, [row.submissionId], (current) => ({ ...current, passedAt: null }));
  return true;
}
