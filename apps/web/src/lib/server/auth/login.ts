import { buildAuthorizationUrl, createPkcePair, randomToken } from '@saerta/integrations';
import type { AuthConfig } from './config';

/** Valores de un intento de login que se guardan en la cookie temporal. */
export interface LoginFlow {
  state: string;
  nonce: string;
  verifier: string;
}

export const callbackPath = '/auth/callback';

export async function startLogin(config: AuthConfig, origin: string): Promise<{ location: string; flow: LoginFlow }> {
  const { verifier, challenge } = await createPkcePair();
  const flow = { state: randomToken(), nonce: randomToken(), verifier };
  const url = buildAuthorizationUrl(
    {
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: origin + callbackPath,
      ...(config.authorizePath ? { authorizationUrl: origin + config.authorizePath } : {}),
    },
    { state: flow.state, nonce: flow.nonce, codeChallenge: challenge, hostedDomain: config.allowedDomain },
  );
  return { location: url.toString(), flow };
}

// Los valores son base64url, que no contiene puntos.
export function serializeLoginFlow(flow: LoginFlow): string {
  return [flow.state, flow.nonce, flow.verifier].join('.');
}

export function parseLoginFlow(value: string | undefined): LoginFlow | null {
  const parts = value?.split('.') ?? [];
  if (parts.length !== 3 || parts.some((p) => p === '')) return null;
  const [state = '', nonce = '', verifier = ''] = parts;
  return { state, nonce, verifier };
}
