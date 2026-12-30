// Google inventado para los tests: claves generadas al vuelo y respuestas sin datos reales.
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';
import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { GOOGLE_JWKS_URL, GOOGLE_TOKEN_URL } from './oauth';

export const CLIENT_ID = 'client-123.apps.googleusercontent.test';

export async function createFakeGoogle() {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'clave-prueba', alg: 'RS256', use: 'sig' };
  const server = setupServer(http.get(GOOGLE_JWKS_URL, () => HttpResponse.json({ keys: [jwk] })));

  /** Firma como Google. `exp` en el payload sustituye a la caducidad por defecto (1 h). */
  const sign = (payload: JWTPayload, key: CryptoKey = privateKey, kid = 'clave-prueba') =>
    new SignJWT(payload)
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuer('https://accounts.google.com')
      .setAudience(CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime(payload.exp ?? '1h')
      .sign(key);

  const respondToTokenRequest = (resolver: (body: URLSearchParams) => Response | Promise<Response>) =>
    server.use(http.post(GOOGLE_TOKEN_URL, async ({ request }) => resolver(new URLSearchParams(await request.text()))));

  return { server, sign, respondToTokenRequest };
}
