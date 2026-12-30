import { redirect } from '@sveltejs/kit';
import { CLASSROOM_KNOWN_COOKIE } from '#lib/server/auth/cookies.ts';
import { connectReason, safeReturnPath } from '#lib/server/classroom/connect.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, cookies }) => {
  const reason = connectReason(url);
  const start = `/auth/classroom?${new URLSearchParams({ volver: safeReturnPath(url.searchParams.get('volver')) })}`;
  // Quien ya conectó no vuelve a leer la explicación. Tras un fallo sí se para aquí: nada de bucles.
  if (!reason && cookies.get(CLASSROOM_KNOWN_COOKIE)) redirect(303, start);
  return { reason, start };
};
