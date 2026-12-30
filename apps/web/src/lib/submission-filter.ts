import type { DeliveryState } from '@saerta/domain';

export type SubmissionFilter = DeliveryState | 'all';

/** Filtros de las entregas y su valor en la dirección (`?estado=`). */
export const SUBMISSION_FILTERS = [
  { filter: 'all', param: null },
  { filter: 'turnedIn', param: 'entregadas' },
  { filter: 'assigned', param: 'asignadas' },
  { filter: 'missing', param: 'sin-entregar' },
  { filter: 'returned', param: 'devueltas' },
] as const satisfies readonly { filter: SubmissionFilter; param: string | null }[];

export const submissionFilter = (url: URL): SubmissionFilter =>
  SUBMISSION_FILTERS.find((f) => f.param !== null && f.param === url.searchParams.get('estado'))?.filter ?? 'all';
