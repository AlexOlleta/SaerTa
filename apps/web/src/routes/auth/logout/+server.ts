import { redirect } from '@sveltejs/kit';
import { SESSION_COOKIE } from '#lib/server/auth/cookies.ts';
import { getAuthDeps } from '#server/auth.server.ts';
import { getGoogleAccess } from '#server/classroom.server.ts';
import type { RequestHandler } from './$types';

// Solo POST: SvelteKit comprueba el origen (CSRF).
export const POST: RequestHandler = async ({ cookies }) => {
  const token = cookies.get(SESSION_COOKIE);
  if (token) {
    await getAuthDeps().sessions.delete(token);
    await getGoogleAccess().delete(token);
  }
  cookies.delete(SESSION_COOKIE, { path: '/' });
  redirect(303, '/acceso');
};
