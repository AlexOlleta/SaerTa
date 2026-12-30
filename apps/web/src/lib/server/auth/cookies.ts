import { SESSION_MAX_AGE_MS } from '@saerta/domain';

/**
 * `__Host-`: el navegador exige Secure, Path=/ y sin Domain. Nombres propios de SaerTa: las cookies
 * de localhost no distinguen el puerto y chocarían con las de otras apps (ADR 0001).
 */
export const SESSION_COOKIE = '__Host-teacher-session';
export const sessionCookieOptions = {
  path: '/',
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  maxAge: SESSION_MAX_AGE_MS / 1000,
} as const;

export const LOGIN_FLOW_COOKIE = 'teacher_login_flow';
export const loginFlowCookieOptions = {
  path: '/auth',
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  maxAge: 10 * 60,
} as const;

/** Permiso de Classroom: el intento, 10 minutos. */
export const CLASSROOM_FLOW_COOKIE = 'teacher_classroom_flow';
export const classroomFlowCookieOptions = { ...loginFlowCookieOptions, path: '/auth/classroom' } as const;

/** Ya se conectó alguna vez desde este navegador: no hace falta volver a explicarlo. Sin datos. */
export const CLASSROOM_KNOWN_COOKIE = 'teacher_classroom';
export const classroomKnownCookieOptions = {
  path: '/',
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  maxAge: 180 * 24 * 60 * 60,
} as const;
