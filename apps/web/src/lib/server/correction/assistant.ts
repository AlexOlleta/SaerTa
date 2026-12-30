// Ida y vuelta con la IA que elija el docente: el texto que copia y la respuesta que pega (ADR 0003).
import { buildPrompt, MAX_REPLY, readReply, type WorkForPrompt } from '@saerta/domain';
import { taskNameRemover } from '#lib/server/downloads/download.ts';
import { needsReview, type TaskRequest } from '#lib/server/downloads/page.ts';
import { mediaType } from '#lib/server/downloads/view.ts';
import { type CorrectionDeps, loadCorrections } from './load';

export const MAX_PROMPT = 200_000;

/** Lo que el docente añade para la IA en una tarea. */
export const MAX_GUIDANCE = 5000;

export type PrepareResult =
  | { ok: true; prompt: string; attachments: string[] }
  | { ok: false; reason: 'none' | 'rubric' | 'long' | 'file' | 'guidance' | 'notes' };

export async function preparePrompt(
  deps: CorrectionDeps,
  request: TaskRequest,
  codes: readonly string[],
  rawGuidance = '',
): Promise<PrepareResult> {
  const { work, rubric, students, submissions, task, rows, of } = await loadCorrections(deps, request);
  // Sin saber si hay rúbrica no se pide nada: la IA trabajaría con otras reglas.
  if (rubric.status === 'unavailable') return { ok: false, reason: 'rubric' };
  // Un formulario manda cada salto de línea como dos caracteres.
  const written = rawGuidance.replaceAll('\r\n', '\n').trim();
  if (written.length > MAX_GUIDANCE) return { ok: false, reason: 'guidance' };
  // El enunciado y las instrucciones también pueden nombrar a la clase ("Grupo 1: …"). No tienen autor:
  // solo nombres claros.
  const removeNames = task && taskNameRemover(task, students, submissions);
  const guidance = removeNames ? removeNames(written, '').text : '';
  // Antes de lo que pueda fallar: así no se pierde lo escrito.
  if (task && guidance !== (await deps.corrections.guidance(task))) {
    await deps.corrections.setGuidance(task, guidance);
  }
  const chosen = rows.filter((r) => codes.includes(r.code) && r.files.length > 0 && !of(r).validation);
  if (!task || !removeNames || chosen.length === 0) return { ok: false, reason: 'none' };
  if (chosen.some(needsReview)) return { ok: false, reason: 'notes' };

  const works: WorkForPrompt[] = [];
  for (const { code, punctuality, files } of chosen) {
    const texts: string[] = [];
    for (const name of files) {
      const bytes = await deps.store.read(task.number, name);
      if (!bytes) return { ok: false, reason: 'file' };
      if (!mediaType(name)) texts.push(new TextDecoder().decode(bytes));
    }
    works.push({ code, punctuality, texts, attachments: files.filter((name) => mediaType(name)) });
  }
  const prompt = buildPrompt({
    title: removeNames(work.title, '').text,
    description: removeNames(work.description, '').text,
    guidance,
    rubric: rubric.status === 'ok' ? rubric.rubric : null,
    works,
  });
  if (prompt.length > MAX_PROMPT) return { ok: false, reason: 'long' };
  return { ok: true, prompt, attachments: works.flatMap((w) => w.attachments) };
}

export type SaveReplyResult =
  | { ok: true; saved: number; incomplete: string[]; skipped: string[]; discarded: number }
  | { ok: false; reason: 'json' | 'empty' | 'rubric' };

export async function saveReply(deps: CorrectionDeps, request: TaskRequest, raw: string): Promise<SaveReplyResult> {
  const { rubric, task, rows } = await loadCorrections(deps, request);
  if (rubric.status === 'unavailable') return { ok: false, reason: 'rubric' };
  if (raw.length > MAX_REPLY) return { ok: false, reason: 'json' };
  const codes = new Map(rows.filter((r) => !r.byHand).map((r) => [r.code, r.submissionId]));
  const reply = readReply(raw, new Set(codes.keys()), rubric.status === 'ok' ? rubric.rubric : null);
  if (!reply.ok) return reply;
  if (!task) return { ok: false, reason: 'empty' };

  const at = deps.now();
  const bySubmission = new Map(reply.proposals.map((p) => [codes.get(p.code) as string, p]));
  const saved: typeof reply.proposals = [];
  const skipped: string[] = [];
  await deps.corrections.change(task, [...bySubmission.keys()], (current) => {
    const proposal = bySubmission.get(current.submissionId) as (typeof reply.proposals)[number];
    // Lo validado es del docente: una respuesta pegada no lo toca.
    if (current.validation) {
      skipped.push(proposal.code);
      return current;
    }
    saved.push(proposal);
    return { ...current, proposal: { at, ...proposal.content } };
  });
  return {
    ok: true,
    saved: saved.length,
    incomplete: saved.filter((p) => p.incomplete).map((p) => p.code),
    skipped,
    discarded: reply.discarded,
  };
}
