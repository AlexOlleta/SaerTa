// La tanda de envíos: a quién le toca, qué se puede pulsar y qué ha pasado con cada uno. Lógica pura.
import type { CommentNote, Shipment } from '@saerta/domain/sending';

/** Se salta ese alumno. */
const SKIPS = ['changed', 'draft', 'selected', 'row', 'dialog', 'returned', 'resubmitted'] as const;
/** Se para la tanda: o no se reconoce la página, o no se sabe si algo ha salido. */
const STOPS = ['page', 'moved', 'comment-doubt', 'return-doubt', 'stopped'] as const;
export type Outcome = 'sent' | (typeof SKIPS)[number] | (typeof STOPS)[number];
export const isOutcome = (value: unknown): value is Outcome =>
  value === 'sent' || [...SKIPS, ...STOPS].some((o) => o === value);
const stops = (outcome: Outcome) => STOPS.some((o) => o === outcome);

export interface Result {
  key: string;
  name: string;
  outcome: Outcome;
  /** Su comentario ha salido, aunque lo demás no. */
  comment: boolean;
}
export interface Batch {
  works: Shipment[];
  results: Result[];
  running: boolean;
  /** Se ha pedido parar: se termina el que está en marcha y no empieza otro. */
  stopping: boolean;
  /** Cuándo ha empezado el que está en marcha. `null`: ninguno. */
  begun: number | null;
  /** Pestaña de Classroom que envía. Solo esa. */
  tabId: number | null;
  /** Pestaña de la app, para avisarla. */
  appTabId: number;
}
/** Comentarios pulsados que la app aún no ha guardado, por entrega. Sobrevive al cierre de Chrome. */
export type Ledger = Record<string, { version: string; state: 'started' | 'published' | 'doubt' }>;

/** Más de lo que puede tardar una entrega: si no ha contestado, la pestaña se ha quedado colgada. */
export const STUCK_MS = 120_000;

export const createBatch = (works: Shipment[], appTabId: number): Batch => ({
  works,
  results: [],
  running: true,
  stopping: false,
  begun: null,
  tabId: null,
  appTabId,
});

export const current = (batch: Batch): Shipment | null =>
  batch.running ? (batch.works[batch.results.length] ?? null) : null;

export const halt = (batch: Batch): Batch => ({ ...batch, running: false, begun: null });

export const requestStop = (batch: Batch, now: number): Batch =>
  batch.begun === null || now - batch.begun > STUCK_MS ? halt(batch) : { ...batch, stopping: true };

export function finish(batch: Batch, outcome: Outcome, comment: boolean): Batch {
  const work = current(batch);
  if (!work) return batch;
  const results = [...batch.results, { key: work.key, name: work.name, outcome, comment }];
  const over = batch.stopping || stops(outcome) || results.length === batch.works.length;
  return { ...batch, results, begun: null, running: !over };
}

/**
 * Lo que se cuenta a la app: solo comentarios con final conocido. Lo que se quedó «en marcha» sin nadie que lo
 * termine es una duda.
 */
export function notes(ledger: Ledger, batch: Batch | null): CommentNote[] {
  const live = batch && batch.begun !== null ? current(batch)?.key : undefined;
  return Object.entries(ledger).flatMap(([key, { version, state }]) =>
    key === live ? [] : [{ key, version, state: state === 'published' ? ('published' as const) : ('doubt' as const) }],
  );
}

/** Lo que enseña la app. */
export const snapshot = (batch: Batch | null, ledger: Ledger) => ({
  /** Clase y tarea, en clave. */
  task: batch?.works[0]?.key.replace(/\/[^/]*$/, '') ?? null,
  running: batch?.running ?? false,
  stopping: batch?.stopping ?? false,
  total: batch?.works.length ?? 0,
  results: batch?.results ?? [],
  notes: notes(ledger, batch),
});
