import type { DeliveryState, Phase, Placement, Punctuality, ShownComment } from '@saerta/domain';
import type { MessageKey } from '#lib/i18n/es.ts';
import type { correctionTones, matchTones, Tone } from '#lib/tone.ts';

// Qué significa cada estado, para la Ayuda. Con `satisfies`: un estado nuevo sin explicar no pasa los tipos.
type Legend<K extends string> = Record<K, MessageKey>;
/** Con sus claves, no solo `string`. */
export const entries = <K extends string>(legend: Record<K, MessageKey>) => Object.entries(legend) as [K, MessageKey][];

export const toneLegend = {
  todo: 'help.tone.todo.text',
  look: 'help.tone.look.text',
  done: 'help.tone.done.text',
  wrong: 'help.tone.wrong.text',
} as const satisfies Legend<Tone>;

export const taskLegend = {
  waiting: 'help.task.waiting.text',
  pending: 'help.task.pending.text',
  done: 'help.task.done.text',
} as const satisfies Legend<string>;

export const deliveryLegend = {
  assigned: 'help.delivery.assigned',
  missing: 'help.delivery.missing',
  turnedIn: 'help.delivery.turnedIn',
  returned: 'help.delivery.returned',
} as const satisfies Legend<DeliveryState>;

/** `assigned` y `missing` ya están entre las entregas; `late` lleva cuánto. */
export const punctualityLegend = {
  onTime: 'help.delivery.onTime',
  noDueDate: 'help.delivery.noDueDate',
} as const satisfies Legend<Exclude<Punctuality['status'], DeliveryState | 'late'>>;

export const correctionLegend = {
  pending: 'help.correction.pending',
  proposed: 'help.correction.proposed',
  validated: 'help.correction.validated',
} as const satisfies Legend<keyof typeof correctionTones>;

export const phaseLegend = {
  check: 'help.phase.check',
  draft: 'help.phase.draft',
  ready: 'help.phase.ready',
  done: 'help.phase.done',
} as const satisfies Legend<Phase>;

export const placedLegend = {
  none: 'help.placed.none.text',
  same: 'help.placed.same.text',
  check: 'help.placed.check.text',
} as const satisfies Legend<Placement>;

export const matchLegend = {
  same: 'help.match.same',
  different: 'help.match.different',
  missing: 'help.match.missing',
} as const satisfies Legend<keyof typeof matchTones>;

export const commentLegend = {
  ready: 'help.comment.ready',
  sent: 'help.comment.sent',
  passed: 'help.comment.passed',
  doubt: 'help.comment.doubt',
} as const satisfies Legend<ShownComment['state']>;
