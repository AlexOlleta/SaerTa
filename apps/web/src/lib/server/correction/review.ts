// Revisar y validar una entrega (docs/specs/fase-3.md). Solo el docente pone aquí niveles, nota y comentario.
import {
  type ChosenLevel,
  type Correction,
  convertGrade,
  criterionMax,
  hideName,
  MAX_COMMENT,
  readPoints,
  rubricGrade,
  showName,
  type Validation,
} from '@saerta/domain';
import { formatDateTime } from '#lib/format.ts';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { viewFile } from '#lib/server/downloads/view.ts';
import { type CorrectionDeps, loadCorrections, resubmitted } from './load';
import { taskProgress } from './progress';

const CODE = /T\d{2,}-A\d{2,}/i;

/** `null` si no hay ningún trabajo con ese código. */
export async function loadReview(deps: CorrectionDeps, request: TaskRequest, code: string) {
  const loaded = await loadCorrections(deps, request);
  const { course, work, rubric, task, of } = loaded;
  const row = loaded.rows.find((r) => r.code === code);
  if (!task || !row) return null;
  // Se pasa de uno a otro dentro de su lista.
  const rows = loaded.rows.filter((r) => r.byHand === row.byHand);
  const at = rows.indexOf(row);
  const { proposal, validation } = of(row);
  const { name, given, notes, reviewed, link, originals, answer, punctuality } = row;
  return {
    course,
    progress: taskProgress(loaded),
    work: { id: work.id, title: work.title, description: work.description, maxPoints: work.maxPoints },
    rubric,
    code,
    name,
    given,
    byHand: row.byHand,
    notes,
    reviewed,
    link,
    originals,
    answer,
    punctuality,
    resubmitted: resubmitted(loaded, row),
    files: await Promise.all(row.files.map((file) => viewFile(deps.store, task.number, file))),
    proposal,
    validation: validation && {
      ...validation,
      comment: showName(validation.comment, given),
      at: formatDateTime(validation.at),
    },
    previous: rows[at - 1]?.code ?? null,
    next: rows[at + 1]?.code ?? null,
  };
}

/** Un comentario tal como se guarda. No puede llevar un código: el alumnado no sabe lo que es. */
export function readComment(raw: string): { ok: true; comment: string } | { ok: false; reason: 'comment' | 'code' } {
  const comment = raw.replace(/\r\n?/g, '\n').trim();
  if (comment.length > MAX_COMMENT) return { ok: false, reason: 'comment' };
  return CODE.test(comment) ? { ok: false, reason: 'code' } : { ok: true, comment };
}

/** Lo validado, sin el nombre del alumno. Lo publicado, igual: si no, el mismo comentario parecería otro. */
export function withValidation(current: Correction, validation: Validation, given: string | null): Correction {
  const { published } = current;
  const hide = (comment: string) => hideName(comment, given);
  return {
    ...current,
    validation: { ...validation, comment: hide(validation.comment) },
    published: published && { ...published, comment: published.comment && hide(published.comment) },
  };
}

export interface ReviewInput {
  /** Criterio → nivel elegido. */
  levels: Readonly<Record<string, string>>;
  /** Criterio → puntos exactos, tal como se escriben; vacío, los del nivel. */
  points: Readonly<Record<string, string>>;
  /** Lo escrito en la casilla de la nota; vacío, la de la rúbrica. */
  grade: string;
  comment: string;
}

export type ValidateFailure = 'rubric' | 'level' | 'points' | 'levels' | 'grade' | 'comment' | 'code';
export type ValidateResult =
  /** `next`: el siguiente sin validar de su lista. */
  { ok: true; next: string | null } | { ok: false; reason: ValidateFailure };

export async function validateWork(
  deps: CorrectionDeps,
  request: TaskRequest,
  code: string,
  input: ReviewInput,
): Promise<ValidateResult | null> {
  const { work, rubric, task, rows, of } = await loadCorrections(deps, request);
  const at = rows.findIndex((r) => r.code === code);
  const row = rows[at];
  if (!task || !row) return null;
  if (rubric.status === 'unavailable') return { ok: false, reason: 'rubric' };

  const criteria = rubric.status === 'ok' ? rubric.rubric.criteria : [];
  const levels: ChosenLevel[] = [];
  const exact: Record<string, number | null> = {};
  for (const criterionId of new Set([...Object.keys(input.levels), ...Object.keys(input.points)])) {
    const criterion = criteria.find((c) => c.id === criterionId);
    const levelId = input.levels[criterionId] ?? null;
    const level = criterion?.levels.find((l) => l.id === levelId);
    if (!criterion || (levelId !== null && !level)) return { ok: false, reason: 'level' };
    const typed = readPoints(input.points[criterionId] ?? '', criterionMax(criterion));
    if (typed === undefined) return { ok: false, reason: 'points' };
    exact[criterionId] = typed;
    if (level || typed !== null) {
      levels.push({ criterionId, levelId, points: typed ?? level?.points ?? null, manualPoints: typed !== null });
    }
  }

  const manual = readPoints(input.grade, work.maxPoints);
  if (manual === undefined) return { ok: false, reason: 'grade' };
  const sum = rubric.status === 'ok' ? rubricGrade(rubric.rubric, input.levels, exact) : null;
  const rubricPoints = rubric.status === 'ok' ? rubric.maxPoints : null;
  const computed =
    sum !== null && rubricPoints !== null && work.maxPoints !== null
      ? convertGrade(sum, rubricPoints, work.maxPoints)
      : null;
  const scored = work.maxPoints !== null && rubricPoints !== null;
  const read = readComment(input.comment);
  const comment = read.ok ? read.comment : null;
  // Sin puntuar nada vale si hay comentario (quien no ha entregado); una rúbrica a medias, no.
  const onlyComment = levels.length === 0 && comment !== '';
  if (scored && manual === null && computed === null && !onlyComment) return { ok: false, reason: 'levels' };

  if (!read.ok) return read;

  const validation = {
    at: deps.now(),
    levels,
    grade: manual ?? computed,
    manualGrade: manual !== null,
    comment: read.comment,
  };
  await deps.corrections.change(task, [row.submissionId], (current) => withValidation(current, validation, row.given));
  const others = [...rows.slice(at + 1), ...rows.slice(0, at)].filter((r) => r.byHand === row.byHand);
  return { ok: true, next: others.find((r) => !of(r).validation)?.code ?? null };
}

/** Vuelve a dejarlo sin validar. La propuesta de la IA se conserva. `false` si no existe. */
export async function reopenWork(deps: CorrectionDeps, request: TaskRequest, code: string): Promise<boolean> {
  const { task, rows } = await loadCorrections(deps, request);
  const row = rows.find((r) => r.code === code);
  if (!task || !row) return false;
  await deps.corrections.change(task, [row.submissionId], (current) => ({ ...current, validation: null }));
  return true;
}
