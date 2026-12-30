/** Límites de sesión (docs/estandares.md, 5): 12 h como máximo y 2 h de inactividad. */
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const SESSION_IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000;
/** La última actividad se guarda como mucho cada 5 min para no escribir en cada petición. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export interface SessionTimes {
  createdAt: Date;
  lastSeenAt: Date;
}

export type SessionStatus = 'active' | 'expired_absolute' | 'expired_idle';

export function sessionStatus(session: SessionTimes, now: Date): SessionStatus {
  const t = now.getTime();
  if (t - session.createdAt.getTime() >= SESSION_MAX_AGE_MS) return 'expired_absolute';
  if (t - session.lastSeenAt.getTime() >= SESSION_IDLE_TIMEOUT_MS) return 'expired_idle';
  return 'active';
}

export function shouldTouch(session: SessionTimes, now: Date): boolean {
  return now.getTime() - session.lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS;
}

export function sessionExpiresAt(session: SessionTimes): Date {
  return new Date(
    Math.min(session.createdAt.getTime() + SESSION_MAX_AGE_MS, session.lastSeenAt.getTime() + SESSION_IDLE_TIMEOUT_MS),
  );
}
