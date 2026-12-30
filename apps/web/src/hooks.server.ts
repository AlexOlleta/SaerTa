import { type Handle, type ServerInit, sequence } from '@sveltejs/kit/hooks';
import { SESSION_COOKIE } from '#lib/server/auth/cookies.ts';
import { isPublicPath, resolveSession } from '#lib/server/auth/session.ts';
import { applySecurityHeaders } from '#lib/server/security-headers.ts';
import { getAuthDeps, initAuth } from '#server/auth.server.ts';
import { getGoogleAccess } from '#server/classroom.server.ts';
import { initDownloads } from '#server/downloads.server.ts';

const securityHeaders: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  applySecurityHeaders(response.headers);
  return response;
};

// Una vez al arrancar: sin configuración obligatoria, el servidor no arranca.
export const init: ServerInit = async () => {
  await initAuth();
  initDownloads();
};

const authentication: Handle = async ({ event, resolve }) => {
  const { sessions, now } = getAuthDeps();
  const token = event.cookies.get(SESSION_COOKIE);
  const { user, expired } = await resolveSession(token, sessions, now());
  event.locals.user = user;
  event.locals.sessionToken = user && token ? token : null;
  if (expired && token) {
    await getGoogleAccess().delete(token);
    event.cookies.delete(SESSION_COOKIE, { path: '/' });
  }
  if (!user && !isPublicPath(event.url.pathname)) {
    const location = expired ? '/acceso?motivo=caducada' : '/acceso';
    return new Response(null, { status: 303, headers: { location } });
  }
  const response = await resolve(event);
  // Con sesión, nada a la caché: un ordenador compartido no debe guardar datos del alumnado.
  if (user && !response.headers.has('cache-control')) response.headers.set('cache-control', 'private, no-store');
  return response;
};

// Las cabeceras de seguridad envuelven todo, también las redirecciones de la autenticación.
export const handle = sequence(securityHeaders, authentication);
