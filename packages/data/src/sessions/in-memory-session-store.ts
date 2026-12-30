import { hashSessionToken, newSessionToken, type SessionRecord, type SessionStore } from './session-store';

const copy = (r: SessionRecord): SessionRecord => ({
  ...r,
  createdAt: new Date(r.createdAt),
  lastSeenAt: new Date(r.lastSeenAt),
});

/** Se pierde al reiniciar la app (ADR 0002). */
export class InMemorySessionStore implements SessionStore {
  readonly #sessions = new Map<string, SessionRecord>();

  async create(record: SessionRecord): Promise<string> {
    const token = newSessionToken();
    this.#sessions.set(await hashSessionToken(token), copy(record));
    return token;
  }

  async get(token: string): Promise<SessionRecord | null> {
    const record = this.#sessions.get(await hashSessionToken(token));
    return record ? copy(record) : null;
  }

  async touch(token: string, at: Date): Promise<void> {
    const record = this.#sessions.get(await hashSessionToken(token));
    if (record) record.lastSeenAt = new Date(at);
  }

  async delete(token: string): Promise<void> {
    this.#sessions.delete(await hashSessionToken(token));
  }
}
