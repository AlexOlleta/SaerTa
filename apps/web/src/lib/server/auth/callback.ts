import { checkIdTokenClaims } from '@saerta/domain';
import type { AuthDeps } from './deps';
import { callbackPath, type LoginFlow } from './login';

export interface CallbackResult {
  location: string;
  /** Solo si el login es válido. */
  sessionToken?: string;
}

const deniedDomain: CallbackResult = { location: '/acceso?motivo=dominio' };
const failed: CallbackResult = { location: '/acceso?motivo=error' };

/** Termina el login (docs/specs/fase-0.md). Nunca registra datos de la cuenta. */
export async function finishLogin(url: URL, flow: LoginFlow | null, deps: AuthDeps): Promise<CallbackResult> {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!flow || !state || state !== flow.state || !code) return failed;

  let claims: Record<string, unknown>;
  try {
    const idToken = await deps.exchangeCode(url.origin + callbackPath, { code, codeVerifier: flow.verifier });
    claims = await deps.verifyIdToken(idToken);
  } catch (error) {
    console.warn('login: fallo con Google', error instanceof Error ? error.name : 'desconocido');
    return failed;
  }

  const now = deps.now();
  const result = checkIdTokenClaims(claims, {
    clientId: deps.config.clientId,
    allowedDomain: deps.config.allowedDomain,
    nonce: flow.nonce,
    now,
  });
  if (!result.ok) {
    console.warn('login: rechazado', result.reason);
    return result.reason === 'wrong_domain' ? deniedDomain : failed;
  }

  const { subject, email, name } = result.identity;
  const sessionToken = await deps.sessions.create({
    userId: subject,
    email,
    name,
    createdAt: now,
    lastSeenAt: now,
  });
  return { location: '/', sessionToken };
}
