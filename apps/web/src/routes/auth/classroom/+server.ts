import { GOOGLE_AUTH_ORIGIN } from '@saerta/integrations';
import { redirect } from '@sveltejs/kit';
import { CLASSROOM_FLOW_COOKIE, classroomFlowCookieOptions } from '#lib/server/auth/cookies.ts';
import { serializeClassroomFlow, startClassroomAuth } from '#lib/server/classroom/connect.ts';
import { getAuthDeps } from '#server/auth.server.ts';
import { heldAccess } from '#server/classroom.server.ts';
import type { RequestHandler } from './$types';

// Pide a Google los permisos de lectura de Classroom. `/auth/*` no exige sesión: se comprueba aquí.
export const GET: RequestHandler = async ({ url, cookies, locals }) => {
  if (!locals.user) redirect(303, '/acceso');
  const returnTo = url.searchParams.get('volver');
  const ask = url.searchParams.get('drive') === '1' ? 'drive' : url.searchParams.get('copia') === '1' ? 'copy' : null;
  const { location, flow } = await startClassroomAuth(getAuthDeps().config, locals.user.email, url.origin, returnTo, {
    ask,
    held: await heldAccess(locals),
  });
  cookies.set(CLASSROOM_FLOW_COOKIE, serializeClassroomFlow(flow), classroomFlowCookieOptions);
  redirect(303, location, { external: [GOOGLE_AUTH_ORIGIN] });
};
