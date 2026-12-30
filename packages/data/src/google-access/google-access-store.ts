import { hashSessionToken } from '../sessions/session-store';

export interface GoogleAccess {
  accessToken: string;
  expiresAt: Date;
  /** También puede leer Drive (ADR 0007). */
  drive?: boolean;
  /** También puede guardar copias en Drive (ADR 0015). */
  copy?: boolean;
}

/** Margen para que un token no caduque a mitad de una página. */
const MARGIN_MS = 60_000;

/**
 * Permiso de Google de cada sesión (ADR 0006). Solo en memoria, a propósito: no debe haber una versión
 * en disco. La clave es el hash del token de la sesión.
 */
export class GoogleAccessStore {
  readonly #entries = new Map<string, GoogleAccess>();

  async set(sessionToken: string, access: GoogleAccess, now: Date): Promise<void> {
    // Las sesiones que se abandonan sin salir no dejan tokens acumulados.
    for (const [key, entry] of this.#entries) if (entry.expiresAt <= now) this.#entries.delete(key);
    const { accessToken, expiresAt, drive = false, copy = false } = access;
    this.#entries.set(await hashSessionToken(sessionToken), { accessToken, expiresAt, drive, copy });
  }

  /** `null` si la sesión no ha conectado o el permiso está caducado o a punto. */
  async get(sessionToken: string, now: Date): Promise<string | null> {
    const key = await hashSessionToken(sessionToken);
    const entry = this.#entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt.getTime() - MARGIN_MS > now.getTime()) return entry.accessToken;
    this.#entries.delete(key);
    return null;
  }

  canReadDrive(sessionToken: string, now: Date): Promise<boolean> {
    return this.#can('drive', sessionToken, now);
  }

  canCopyToDrive(sessionToken: string, now: Date): Promise<boolean> {
    return this.#can('copy', sessionToken, now);
  }

  async #can(what: 'drive' | 'copy', sessionToken: string, now: Date): Promise<boolean> {
    if (!(await this.get(sessionToken, now))) return false;
    return this.#entries.get(await hashSessionToken(sessionToken))?.[what] ?? false;
  }

  async delete(sessionToken: string): Promise<void> {
    this.#entries.delete(await hashSessionToken(sessionToken));
  }

  get size(): number {
    return this.#entries.size;
  }
}
