import { redirect } from '@sveltejs/kit';
import { finishLogin } from '#lib/server/auth/callback.ts';
import {
  LOGIN_FLOW_COOKIE,
  loginFlowCookieOptions,
  SESSION_COOKIE,
  sessionCookieOptions,
} from '#lib/server/auth/cookies.ts';
import { parseLoginFlow } from '#lib/server/auth/login.ts';
import { getAuthDeps } from '#server/auth.server.ts';
import { getGoogleAccess } from '#server/classroom.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
  const flow = parseLoginFlow(cookies.get(LOGIN_FLOW_COOKIE));
  cookies.delete(LOGIN_FLOW_COOKIE, { path: loginFlowCookieOptions.path });

  const result = await finishLogin(url, flow, getAuthDeps());
  if (result.sessionToken) {
    // Nunca se reutiliza una sesión anterior (fijación de sesión).
    const previous = cookies.get(SESSION_COOKIE);
    if (previous) {
      await getAuthDeps().sessions.delete(previous);
      await getGoogleAccess().delete(previous);
    }
    cookies.set(SESSION_COOKIE, result.sessionToken, sessionCookieOptions);
  }
  redirect(303, result.location);
};
