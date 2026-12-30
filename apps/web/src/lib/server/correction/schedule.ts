// Enviar a una hora (docs/specs/fase-4c.md). La app guarda qué y cuándo; quien envía es la extensión.
import type { FileCorrectionStore } from '@saerta/data';
import { commentState, type Planned, type SendingChoice, submissionKey } from '@saerta/domain';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { isDraftVersion } from './drafts';
import { loadHandoverPage } from './handover';
import { type CorrectionDeps, loadCorrections } from './load';
import { type Chosen, prepareSending } from './sending';

const MIN_MS = 5_000;
const MAX_MS = 31 * 24 * 60 * 60 * 1000;

/** Sustituye a lo que hubiera programado en la tarea. `stale`: algo ha cambiado desde que se repasó. */
export async function scheduleSending(
  deps: CorrectionDeps,
  request: TaskRequest,
  choice: SendingChoice,
  chosen: readonly Chosen[],
  at: Date,
  id: string,
): Promise<Planned | 'stale' | 'time'> {
  const { works, drafts } = await loadHandoverPage(deps, request);
  const { task } = await loadCorrections(deps, request);
  const wait = at.getTime() - deps.now().getTime();
  if (!(wait >= MIN_MS && wait <= MAX_MS)) return 'time';
  const shipments = await prepareSending(deps, request, choice, chosen);
  if (!task || !shipments) return 'stale';
  const ids = new Map([...works, ...drafts].map((w) => [submissionKey(w.link ?? ''), w.submissionId]));
  const items = shipments.map(({ key, version, comment }) => ({
    key,
    version,
    submissionId: ids.get(key) ?? '',
    comment: comment !== null,
  }));
  await deps.corrections.setSchedule(task, { id, at, choice, items });
  return { id, at: at.toISOString(), works: shipments };
}

/** Lo programado, otra vez para la extensión: lo pierde si se cierra Chrome. `null`: ya no queda o ha pasado. */
export async function reactivateSchedule(deps: CorrectionDeps, request: TaskRequest): Promise<Planned | null> {
  const { schedule, works, drafts } = await loadHandoverPage(deps, request);
  if (!schedule || new Date(schedule.at) <= deps.now()) return null;
  const chosen = [...works, ...drafts].filter((w) => schedule.codes.includes(w.code));
  const shipments = await prepareSending(deps, request, schedule.choice, chosen);
  return shipments && { id: schedule.id, at: schedule.at, works: shipments };
}

export async function cancelSchedule(deps: CorrectionDeps, request: TaskRequest): Promise<void> {
  const { task } = await loadCorrections(deps, request);
  if (task) await deps.corrections.setSchedule(task, null);
}

/**
 * Lo que pregunta la extensión a la hora, sin sesión: qué sigue como se repasó. Sin nombres, notas ni textos.
 * `null`: se ha cancelado o no existe.
 */
export async function standingItems(corrections: FileCorrectionStore, id: string) {
  const found = await corrections.findSchedule(id);
  if (!found) return null;
  const saved = new Map(found.corrections.map((c) => [c.submissionId, c]));
  return found.schedule.items.flatMap(({ submissionId, key, version, comment }) => {
    const correction = saved.get(submissionId);
    const validated = correction?.validation?.at.toISOString();
    // La nota de un borrador la comprueba la extensión en Classroom; validar aquí la entrega lo saca.
    if (isDraftVersion(version)) return validated ? [] : [{ key, version }];
    if (!correction || validated !== version) return [];
    const state = commentState(correction);
    // El comentario ya lo tiene la extensión: si después lo llevó el docente, saldría dos veces.
    return state === 'doubt' || (state === 'passed' && comment !== false) ? [] : [{ key, version }];
  });
}
