// Conexión con Classroom (docs/specs/fase-1.md): pide los permisos y guarda el token en memoria.
import type { GoogleAccessStore } from '@saerta/data';
import { CLASSROOM_SCOPES, DRIVE_COPY_SCOPE, DRIVE_SCOPE, missingScopes } from '@saerta/integrations';
import { z } from 'zod';
import type { AuthConfig } from '#lib/server/auth/config.ts';
import {
  finishScopedAuth,
  parseCookieJson,
  type ScopedAuthDeps,
  scopedFlowSchema,
  serializeCookieJson,
  startScopedAuth,
} from '#lib/server/auth/scoped-auth.ts';

export const classroomCallbackPath = '/auth/classroom/callback';

export const CONNECT_REASONS = ['permiso', 'bloqueado', 'error'] as const;
export type ConnectReason = (typeof CONNECT_REASONS)[number];

const RETURN_PATH = /^\/clases(\/[A-Za-z0-9_-]{1,200}(\/tareas\/[A-Za-z0-9_-]{1,200}(\/(descarga|copia))?)?)?$/;

/** Adónde volver después de conectar: solo páginas de clases; cualquier otra cosa, a Mis clases. */
export const safeReturnPath = (value: string | null | undefined): string =>
  value && RETURN_PATH.test(value) ? value : '/clases';

export function connectPath(returnTo: string, reason?: ConnectReason): string {
  const query = new URLSearchParams({ volver: safeReturnPath(returnTo), ...(reason ? { motivo: reason } : {}) });
  return `/classroom/conectar?${query}`;
}

/** Pide además leer Drive, para descargar (ADR 0007). */
export const drivePath = (returnTo: string): string =>
  `/auth/classroom?${new URLSearchParams({ volver: safeReturnPath(returnTo), drive: '1' })}`;

/** Pide además guardar copias en Drive (ADR 0015). */
export const copyPath = (returnTo: string): string =>
  `/auth/classroom?${new URLSearchParams({ volver: safeReturnPath(returnTo), copia: '1' })}`;

/** Los permisos que se piden aparte, al usarlos. */
const EXTRA_SCOPES = { drive: DRIVE_SCOPE, copy: DRIVE_COPY_SCOPE } as const;
export type ExtraAccess = keyof typeof EXTRA_SCOPES;

export const connectReason = (url: URL): ConnectReason | null =>
  CONNECT_REASONS.find((r) => r === url.searchParams.get('motivo')) ?? null;

const flowSchema = scopedFlowSchema.extend({
  returnTo: z.string().max(500),
  ask: z.enum(['drive', 'copy']).nullable(),
});
export type ClassroomFlow = z.infer<typeof flowSchema>;
export const serializeClassroomFlow = (flow: ClassroomFlow) => serializeCookieJson(flow);
export const parseClassroomFlow = (value: string | undefined) => parseCookieJson(value, flowSchema);

export async function startClassroomAuth(
  oauth: AuthConfig,
  email: string,
  origin: string,
  returnTo: string | null,
  /** `held`: lo que ya tiene la sesión, para no perderlo al cambiar de token. */
  { ask = null, held = [] }: { ask?: ExtraAccess | null; held?: readonly ExtraAccess[] } = {},
) {
  const extra = (['drive', 'copy'] as const).filter((e) => e === ask || held.includes(e));
  const { location, flow } = await startScopedAuth(oauth, {
    scopes: [...CLASSROOM_SCOPES, ...extra.map((e) => EXTRA_SCOPES[e])],
    callbackPath: classroomCallbackPath,
    email,
    origin,
  });
  return { location, flow: { ...flow, returnTo: safeReturnPath(returnTo), ask } };
}

export interface ConnectDeps extends ScopedAuthDeps {
  access: GoogleAccessStore;
}

const withReason = (returnTo: string, reason: ConnectReason) => `${safeReturnPath(returnTo)}?motivo=${reason}`;

/** Vuelta de Google. Solo conecta si la cuenta es la de la sesión y concedió todos los permisos. */
export async function finishClassroomAuth(
  deps: ConnectDeps,
  url: URL,
  flow: ClassroomFlow | null,
  session: { token: string; subject: string },
): Promise<{ connected: boolean; location: string }> {
  if (!flow) return { connected: false, location: connectPath('/clases', 'error') };
  const grant = await finishScopedAuth(deps, url, flow, session.subject, {
    scopes: CLASSROOM_SCOPES,
    callbackPath: classroomCallbackPath,
    label: 'classroom',
  });
  if (!grant.ok) {
    const reason = grant.reason === 'denied' ? 'permiso' : 'error';
    // Sin los permisos de Drive se siguen viendo las clases con el que ya había.
    const location = flow.ask ? withReason(flow.returnTo, reason) : connectPath(flow.returnTo, reason);
    return { connected: false, location };
  }
  // Google también puede incluir Drive si se concedió otro día.
  const has = (extra: ExtraAccess) => missingScopes([EXTRA_SCOPES[extra]], grant.scopes).length === 0;
  await deps.access.set(session.token, { ...grant, drive: has('drive'), copy: has('copy') }, deps.now());
  const missing = flow.ask !== null && !has(flow.ask);
  return { connected: true, location: missing ? withReason(flow.returnTo, 'permiso') : safeReturnPath(flow.returnTo) };
}
