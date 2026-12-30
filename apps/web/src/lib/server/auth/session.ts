import type { SessionStore } from '@saerta/data';
import { sessionStatus, shouldTouch } from '@saerta/domain';

/** Quien tiene la sesión. */
export interface SessionUser {
  /** `sub` de la cuenta de Google. */
  id: string;
  email: string;
  name: string | null;
}

export async function resolveSession(
  token: string | undefined,
  sessions: SessionStore,
  now: Date,
): Promise<{ user: SessionUser | null; expired: boolean }> {
  if (!token) return { user: null, expired: false };
  const session = await sessions.get(token);
  if (!session) return { user: null, expired: false };

  if (sessionStatus(session, now) !== 'active') {
    await sessions.delete(token);
    return { user: null, expired: true };
  }
  if (shouldTouch(session, now)) await sessions.touch(token, now);
  return {
    user: { id: session.userId, email: session.email, name: session.name },
    expired: false,
  };
}

// `/demo/google/authorize` responde 404 si el modo demo está apagado.
const publicPaths = new Set(['/acceso', '/demo/google/authorize', '/favicon.svg', '/robots.txt']);

/** Lo que pregunta la extensión a la hora de un envío programado (ADR 0011). */
const planned = /^\/programado\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Rutas accesibles sin sesión. Todo lo demás exige login. */
export function isPublicPath(pathname: string): boolean {
  return (
    publicPaths.has(pathname) ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/_app/') ||
    planned.test(pathname)
  );
}
