import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

const reasons = ['dominio', 'caducada', 'error'] as const;
export type LoginReason = (typeof reasons)[number];

export const load: PageServerLoad = ({ locals, url }) => {
  if (locals.user) redirect(303, '/');
  const motivo = url.searchParams.get('motivo');
  const reason = reasons.find((r) => r === motivo) ?? null;
  return { reason };
};
