import { z } from 'zod';
import { GOOGLE_AUTH_URL, type GoogleOAuthConfig, GoogleOAuthError, requestTokens } from './oauth';

// Autorización incremental (ADR 0006): se pide un ámbito más solo cuando se va a usar,
// para la cuenta de la sesión, y el token de acceso solo vive en memoria.

export interface IncrementalAuthorizationRequest {
  /** El ámbito nuevo, p. ej. los de Classroom. */
  scope: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  hostedDomain: string;
  /** Correo de la sesión: Google propone esa cuenta. El servidor comprueba después el `sub`. */
  loginHint: string;
}

export function buildIncrementalAuthorizationUrl(config: GoogleOAuthConfig, request: IncrementalAuthorizationRequest) {
  const url = new URL(config.authorizationUrl ?? GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: `openid ${request.scope}`,
    include_granted_scopes: 'true',
    login_hint: request.loginHint,
    state: request.state,
    nonce: request.nonce,
    code_challenge: request.codeChallenge,
    code_challenge_method: 'S256',
    hd: request.hostedDomain,
  }).toString();
  return url;
}

/**
 * Google puede responder con otro nombre equivalente del ámbito de Classroom pedido
 * (`student-submissions` por `coursework`). Solo se acepta el mismo alcance y la misma lectura.
 */
const sameScope = (scope: string) => scope.replace('/classroom.student-submissions.', '/classroom.coursework.');

/** Los ámbitos pedidos que Google no ha concedido. */
export function missingScopes(requested: readonly string[], granted: readonly string[]): string[] {
  const names = new Set(granted.map(sameScope));
  return requested.filter((scope) => !names.has(sameScope(scope)));
}

const accessResponseSchema = z.object({
  id_token: z.string().min(1),
  access_token: z.string().min(1),
  scope: z.string().optional(),
  /** Segundos de validez. */
  expires_in: z.number().positive(),
});

export interface AccessGrant {
  idToken: string;
  /** Solo en memoria (ADR 0006). */
  accessToken: string;
  expiresInSeconds: number;
  scopes: string[];
}

export async function exchangeCodeForAccess(
  config: GoogleOAuthConfig,
  request: { code: string; codeVerifier: string },
  fetchFn: typeof fetch = fetch,
): Promise<AccessGrant> {
  const parsed = accessResponseSchema.safeParse(await requestTokens(config, request, fetchFn));
  if (!parsed.success) throw new GoogleOAuthError('invalid_token_response');
  return {
    idToken: parsed.data.id_token,
    accessToken: parsed.data.access_token,
    expiresInSeconds: parsed.data.expires_in,
    scopes: (parsed.data.scope ?? '').split(' ').filter(Boolean),
  };
}
