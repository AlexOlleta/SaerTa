import { GOOGLE_AUTH_ORIGIN } from '@saerta/integrations';
import { redirect } from '@sveltejs/kit';
import { LOGIN_FLOW_COOKIE, loginFlowCookieOptions } from '#lib/server/auth/cookies.ts';
import { serializeLoginFlow, startLogin } from '#lib/server/auth/login.ts';
import { getAuthDeps } from '#server/auth.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
  const { location, flow } = await startLogin(getAuthDeps().config, url.origin);
  cookies.set(LOGIN_FLOW_COOKIE, serializeLoginFlow(flow), loginFlowCookieOptions);
  // SvelteKit solo permite redirigir fuera a orígenes de la lista.
  redirect(303, location, { external: [GOOGLE_AUTH_ORIGIN] });
};
