import { redirect } from '@sveltejs/kit';
import {
  CLASSROOM_FLOW_COOKIE,
  CLASSROOM_KNOWN_COOKIE,
  classroomFlowCookieOptions,
  classroomKnownCookieOptions,
} from '#lib/server/auth/cookies.ts';
import { finishClassroomAuth, parseClassroomFlow } from '#lib/server/classroom/connect.ts';
import { connectDeps } from '#server/classroom.server.ts';
import type { RequestHandler } from './$types';

// Vuelta de Google con el permiso de Classroom. `/auth/*` no exige sesión: se comprueba aquí.
export const GET: RequestHandler = async ({ url, cookies, locals }) => {
  const flow = parseClassroomFlow(cookies.get(CLASSROOM_FLOW_COOKIE));
  cookies.delete(CLASSROOM_FLOW_COOKIE, { path: classroomFlowCookieOptions.path });
  if (!locals.user || !locals.sessionToken) redirect(303, '/acceso');
  const session = { token: locals.sessionToken, subject: locals.user.id };
  const { connected, location } = await finishClassroomAuth(connectDeps(), url, flow, session);
  // Si no se conecta, la próxima vez se vuelve a explicar en vez de insistir con Google.
  if (connected) cookies.set(CLASSROOM_KNOWN_COOKIE, '1', classroomKnownCookieOptions);
  else if (!flow?.drive) cookies.delete(CLASSROOM_KNOWN_COOKIE, { path: classroomKnownCookieOptions.path });
  redirect(303, location);
};
