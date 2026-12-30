import { createRemoteJWKSet, type JWTPayload, type JWTVerifyGetKey, jwtVerify } from 'jose';
import { z } from 'zod';

export const GOOGLE_AUTH_ORIGIN = 'https://accounts.google.com';
export const GOOGLE_AUTH_URL = `${GOOGLE_AUTH_ORIGIN}/o/oauth2/v2/auth`;
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Solo para el Google falso del modo demo. Por defecto, el de Google. */
  authorizationUrl?: string;
}

export type GoogleOAuthErrorCode = 'token_exchange_failed' | 'invalid_token_response' | 'invalid_id_token';

/** Error sin datos de la respuesta de Google (pueden incluir información de la cuenta). */
export class GoogleOAuthError extends Error {
  constructor(
    readonly code: GoogleOAuthErrorCode,
    readonly status?: number,
  ) {
    super(`Google OAuth: ${code}${status === undefined ? '' : ` (HTTP ${status})`}`);
    this.name = 'GoogleOAuthError';
  }
}

export interface AuthorizationRequest {
  state: string;
  nonce: string;
  codeChallenge: string;
  /** Solo es una pista para Google: el dominio se valida siempre en el servidor. */
  hostedDomain: string;
}

export function buildAuthorizationUrl(config: GoogleOAuthConfig, request: AuthorizationRequest): URL {
  const url = new URL(config.authorizationUrl ?? GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: request.state,
    nonce: request.nonce,
    code_challenge: request.codeChallenge,
    code_challenge_method: 'S256',
    hd: request.hostedDomain,
    prompt: 'select_account',
  }).toString();
  return url;
}

const tokenResponseSchema = z.object({ id_token: z.string().min(1) });

/** POST al endpoint de tokens de Google. Devuelve el cuerpo JSON (o `null`); falla sin exponer la respuesta. */
export async function requestTokens(
  config: GoogleOAuthConfig,
  { code, codeVerifier }: { code: string; codeVerifier: string },
  fetchFn: typeof fetch = fetch,
): Promise<unknown> {
  const response = await fetchFn(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
    }),
  });
  if (!response.ok) throw new GoogleOAuthError('token_exchange_failed', response.status);
  return response.json().catch(() => null);
}

/** Cambia el código por tokens y devuelve solo el ID token: no se guardan tokens de acceso (ADR 0006). */
export async function exchangeCode(
  config: GoogleOAuthConfig,
  request: { code: string; codeVerifier: string },
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const parsed = tokenResponseSchema.safeParse(await requestTokens(config, request, fetchFn));
  if (!parsed.success) throw new GoogleOAuthError('invalid_token_response');
  return parsed.data.id_token;
}

/**
 * Verifica firma, emisor, audiencia y caducidad de un ID token. Por defecto, con las claves públicas
 * de Google; `keys` solo para el Google falso del modo demo. `now` fija el reloj (tests).
 */
export function createIdTokenVerifier({
  clientId,
  jwksUrl = GOOGLE_JWKS_URL,
  keys,
  now,
}: {
  clientId: string;
  jwksUrl?: string;
  keys?: JWTVerifyGetKey;
  now?: () => Date;
}) {
  const jwks = keys ?? createRemoteJWKSet(new URL(jwksUrl));
  return async (idToken: string): Promise<JWTPayload> => {
    try {
      const { payload } = await jwtVerify(idToken, jwks, {
        issuer: GOOGLE_ISSUERS,
        audience: clientId,
        algorithms: ['RS256'],
        ...(now ? { currentDate: now() } : {}),
      });
      return payload;
    } catch {
      throw new GoogleOAuthError('invalid_id_token');
    }
  };
}
