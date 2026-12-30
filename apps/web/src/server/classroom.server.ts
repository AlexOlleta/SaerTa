// Classroom real o el inventado del modo demo, y el permiso de Google de cada sesión (ADR 0006).
import { GoogleAccessStore } from '@saerta/data';
import {
  type ClassroomClient,
  createClassroomClient,
  DEMO_CLIENT_ID,
  exchangeCodeForAccess,
} from '@saerta/integrations';
import { error, redirect } from '@sveltejs/kit';
import { type ConnectDeps, connectPath, type ExtraAccess } from '#lib/server/classroom/connect.ts';
import { readFailure } from '#lib/server/classroom/pages.ts';
import { getAuthDeps, getDemo } from '#server/auth.server.ts';

const access = new GoogleAccessStore();
const classroom = createClassroomClient();

export const getGoogleAccess = () => access;

export const canReadDrive = async ({ sessionToken }: App.Locals): Promise<boolean> =>
  sessionToken !== null && (await access.canReadDrive(sessionToken, getAuthDeps().now()));

export const canCopyToDrive = async ({ sessionToken }: App.Locals): Promise<boolean> =>
  sessionToken !== null && (await access.canCopyToDrive(sessionToken, getAuthDeps().now()));

/** Los permisos aparte que ya tiene la sesión. */
export async function heldAccess(locals: App.Locals): Promise<ExtraAccess[]> {
  const [drive, copy] = [await canReadDrive(locals), await canCopyToDrive(locals)];
  return [...(drive ? (['drive'] as const) : []), ...(copy ? (['copy'] as const) : [])];
}

export function connectDeps(): ConnectDeps {
  const { config, verifyIdToken, now } = getAuthDeps();
  const demo = getDemo();
  const { clientId, clientSecret } = config;
  return {
    access,
    oauth: config,
    exchange: demo
      ? (redirectUri, request) => demo.oidc.exchangeForAccess({ ...request, clientId: DEMO_CLIENT_ID, redirectUri })
      : (redirectUri, request) => exchangeCodeForAccess({ clientId, clientSecret, redirectUri }, request),
    verifyIdToken,
    now,
  };
}

/**
 * Lee de Classroom con el permiso de la sesión. Sin permiso, lleva a conectar y después vuelve aquí.
 * `inCourse`: se pide una clase concreta, y una ajena da el mismo 404 que una inexistente.
 */
export async function readClassroom<T>(
  { locals, url }: { locals: App.Locals; url: URL },
  { inCourse }: { inCourse: boolean },
  read: (client: ClassroomClient, accessToken: string) => Promise<T>,
): Promise<T> {
  const { sessionToken } = locals;
  const accessToken = sessionToken ? await access.get(sessionToken, getAuthDeps().now()) : null;
  if (!sessionToken || !accessToken) redirect(303, connectPath(url.pathname));
  try {
    return await read(getDemo()?.classroom ?? classroom, accessToken);
  } catch (cause) {
    const failure = readFailure(cause, inCourse);
    if (failure.kind === 'notFound') error(404);
    console.warn('classroom: no se pudo leer', cause instanceof Error ? cause.message : 'desconocido');
    if (failure.kind === 'failed') error(502);
    if (failure.forget) await access.delete(sessionToken);
    redirect(303, connectPath(url.pathname, failure.reason));
  }
}
