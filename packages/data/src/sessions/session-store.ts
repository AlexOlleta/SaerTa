/** Sesión de un docente en el servidor (ADR 0002). Sin tokens de Google. */
export interface SessionRecord {
  /** `sub` de la cuenta de Google. */
  userId: string;
  email: string;
  name: string | null;
  createdAt: Date;
  lastSeenAt: Date;
}

/**
 * Almacén de sesiones. La cookie lleva el token; el almacén solo guarda su hash,
 * así que una filtración del almacén no permite suplantar sesiones.
 */
export interface SessionStore {
  /** Guarda la sesión y devuelve el token para la cookie. */
  create(record: SessionRecord): Promise<string>;
  get(token: string): Promise<SessionRecord | null>;
  touch(token: string, at: Date): Promise<void>;
  delete(token: string): Promise<void>;
}

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_');
}

export function newSessionToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return base64url(new Uint8Array(digest));
}
