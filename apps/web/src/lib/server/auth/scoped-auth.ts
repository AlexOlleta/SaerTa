// Autorización incremental (ADR 0006): se piden los permisos al usarlos, para la cuenta de
// la sesión. El token de acceso solo vive en memoria (ADR 0006).
import { checkIdTokenClaims } from '@saerta/domain';
import {
  type AccessGrant,
  buildIncrementalAuthorizationUrl,
  createPkcePair,
  missingScopes,
  randomToken,
} from '@saerta/integrations';
import { z } from 'zod';
import type { AuthConfig } from './config.ts';

export interface ScopedAuthDeps {
  oauth: AuthConfig;
  exchange: (redirectUri: string, request: { code: string; codeVerifier: string }) => Promise<AccessGrant>;
  verifyIdToken: (idToken: string) => Promise<Record<string, unknown>>;
  now: () => Date;
}

/** Lo que va en la cookie temporal entre la ida y la vuelta de Google. */
export const scopedFlowSchema = z.object({
  state: z.string().min(1).max(100),
  nonce: z.string().min(1).max(100),
  verifier: z.string().min(1).max(200),
});
export type ScopedFlow = z.infer<typeof scopedFlowSchema>;

export interface ScopedRequest {
  scopes: readonly string[];
  callbackPath: string;
  email: string;
  origin: string;
}

export async function startScopedAuth(
  oauth: AuthConfig,
  request: ScopedRequest,
): Promise<{ location: string; flow: ScopedFlow }> {
  const { verifier, challenge } = await createPkcePair();
  const flow = { state: randomToken(), nonce: randomToken(), verifier };
  const url = buildIncrementalAuthorizationUrl(
    {
      clientId: oauth.clientId,
      clientSecret: oauth.clientSecret,
      redirectUri: request.origin + request.callbackPath,
      ...(oauth.authorizePath ? { authorizationUrl: request.origin + oauth.authorizePath } : {}),
    },
    {
      scope: request.scopes.join(' '),
      state: flow.state,
      nonce: flow.nonce,
      codeChallenge: challenge,
      hostedDomain: oauth.allowedDomain,
      loginHint: request.email,
    },
  );
  return { location: url.toString(), flow };
}

export type GrantResult =
  | { ok: true; accessToken: string; expiresAt: Date; scopes: string[] }
  | { ok: false; reason: 'denied' | 'failed' };

/**
 * Comprueba la vuelta de Google y devuelve el token de acceso. Exige el mismo `state`, un ID token
 * válido con el `nonce` del intento, que su `sub` sea el de la sesión y todos los ámbitos pedidos.
 * `label` solo nombra el flujo en el registro.
 */
export async function finishScopedAuth(
  deps: ScopedAuthDeps,
  url: URL,
  flow: ScopedFlow,
  sessionSubject: string,
  expected: { scopes: readonly string[]; callbackPath: string; label: string },
): Promise<GrantResult> {
  if (url.searchParams.get('state') !== flow.state) return { ok: false, reason: 'failed' };
  if (url.searchParams.get('error') === 'access_denied') {
    console.warn(`${expected.label}: permiso cancelado o rechazado en Google`);
    return { ok: false, reason: 'denied' };
  }
  const code = url.searchParams.get('code');
  if (!code) return { ok: false, reason: 'failed' };
  let grant: AccessGrant;
  let claims: Record<string, unknown>;
  try {
    grant = await deps.exchange(url.origin + expected.callbackPath, { code, codeVerifier: flow.verifier });
    claims = await deps.verifyIdToken(grant.idToken);
  } catch (error) {
    console.warn(`${expected.label}: fallo con Google`, error instanceof Error ? error.name : 'desconocido');
    return { ok: false, reason: 'failed' };
  }
  const checked = checkIdTokenClaims(claims, {
    clientId: deps.oauth.clientId,
    allowedDomain: deps.oauth.allowedDomain,
    nonce: flow.nonce,
    now: deps.now(),
  });
  // Nadie usa los datos de Google de otra cuenta, aunque la elija en Google.
  if (!checked.ok || checked.identity.subject !== sessionSubject) {
    console.warn(`${expected.label}: cuenta distinta de la sesión o token no válido`);
    return { ok: false, reason: 'failed' };
  }
  const missing = missingScopes(expected.scopes, grant.scopes);
  if (missing.length > 0) {
    // Solo nombres de permisos: ni token ni cuenta.
    console.warn(`${expected.label}: faltan permisos`, missing.join(' '));
    return { ok: false, reason: 'denied' };
  }
  const expiresAt = new Date(deps.now().getTime() + grant.expiresInSeconds * 1000);
  return { ok: true, accessToken: grant.accessToken, expiresAt, scopes: grant.scopes };
}

/** Lee la cookie del flujo como cualquier entrada: `null` si no cuadra. */
export function parseCookieJson<T>(value: string | undefined, schema: z.ZodType<T>): T | null {
  if (!value || value.length > 4000) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const serializeCookieJson = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
