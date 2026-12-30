// Google falso (OIDC mínimo) para el modo demo y los E2E (docs/specs/fase-0.md).
// Solo firma para cuentas de un dominio `.test` (reservado: ninguna cuenta real lo tiene).
// La clave se genera en memoria al crearlo; sus tokens no valen con las claves de Google ni al revés.

import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey, SignJWT } from 'jose';
import { GOOGLE_AUTH_ORIGIN } from './oauth';
import { pkceChallenge, randomToken } from './pkce';

export const DEMO_CLIENT_ID = 'demo.apps.googleusercontent.test';
const CODE_LIFETIME_MS = 60_000;
const ACCESS_TOKEN_LIFETIME_MS = 3_600_000;
const TEST_DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.test$/;

export interface FakeAccount {
  subject: string;
  email: string;
  name: string;
}

export interface FakeAuthorizeRequest {
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  /** Ámbitos pedidos (`scope`), p. ej. `openid` y los de Classroom en la autorización incremental. */
  scopes: string[];
  /** Cuenta propuesta (`login_hint`): la de la sesión en la autorización incremental. */
  loginHint: string | null;
}

/** Lo que devuelve el canje para la autorización incremental. */
export interface FakeAccessGrant {
  idToken: string;
  accessToken: string;
  expiresInSeconds: number;
  scopes: string[];
}

type ExchangeRequest = { code: string; codeVerifier: string; clientId: string; redirectUri: string };

export type FakeAuthorizeRejection = 'invalid_request' | 'unknown_client' | 'bad_redirect' | 'wrong_domain';
export type FakeAuthorizeCheck =
  | { ok: true; request: FakeAuthorizeRequest }
  | { ok: false; reason: FakeAuthorizeRejection };

export class FakeOidcError extends Error {
  constructor(readonly code: 'invalid_grant' | 'invalid_client') {
    super(`Google falso: ${code}`);
    this.name = 'FakeOidcError';
  }
}

export interface FakeOidc {
  readonly accounts: readonly FakeAccount[];
  /** Claves públicas para `createIdTokenVerifier`. */
  readonly keys: JWTVerifyGetKey;
  /** `redirectUris`: los callbacks de la app (login y permisos). */
  checkAuthorize(query: URLSearchParams, redirectUris: string | readonly string[]): FakeAuthorizeCheck;
  /** Código de un solo uso para la cuenta elegida; `null` si la cuenta no existe. */
  issueCode(request: FakeAuthorizeRequest, subject: string): string | null;
  exchange(request: ExchangeRequest): Promise<string>;
  /** Como `exchange`, con un token de acceso para los servicios falsos. */
  exchangeForAccess(request: ExchangeRequest): Promise<FakeAccessGrant>;
  /** Cuenta dueña de un token de acceso vigente con ese ámbito; `null` si no vale. */
  accessTokenSubject(accessToken: string, scope: string): string | null;
}

export function isTestDomain(domain: string): boolean {
  return TEST_DOMAIN.test(domain);
}

interface GrantedToken {
  subject: string;
  scopes: string[];
  expiresAt: number;
}

interface PendingCode extends FakeAuthorizeRequest {
  account: FakeAccount;
  expiresAt: number;
}

export async function createFakeOidc(options: {
  domain: string;
  accounts: readonly FakeAccount[];
  now?: () => Date;
}): Promise<FakeOidc> {
  const domain = options.domain.toLowerCase();
  if (!isTestDomain(domain)) throw new Error('El Google falso solo funciona con un dominio .test');
  for (const account of options.accounts) {
    if (!account.email.toLowerCase().endsWith(`@${domain}`)) {
      throw new Error('El Google falso solo firma para cuentas del dominio configurado');
    }
  }
  const now = options.now ?? (() => new Date());
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const kid = `demo-${randomToken(8)}`;
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const codes = new Map<string, PendingCode>();
  const accessTokens = new Map<string, GrantedToken>();

  function checkAuthorize(query: URLSearchParams, redirectUris: string | readonly string[]): FakeAuthorizeCheck {
    if (query.get('client_id') !== DEMO_CLIENT_ID) return { ok: false, reason: 'unknown_client' };
    const redirectUri = query.get('redirect_uri');
    const allowed: readonly string[] = typeof redirectUris === 'string' ? [redirectUris] : redirectUris;
    if (!redirectUri || !allowed.includes(redirectUri)) return { ok: false, reason: 'bad_redirect' };
    if (query.get('hd')?.toLowerCase() !== domain) return { ok: false, reason: 'wrong_domain' };
    const state = query.get('state');
    const nonce = query.get('nonce');
    const codeChallenge = query.get('code_challenge');
    if (
      query.get('response_type') !== 'code' ||
      query.get('code_challenge_method') !== 'S256' ||
      !state ||
      !nonce ||
      !codeChallenge
    ) {
      return { ok: false, reason: 'invalid_request' };
    }
    const scopes = (query.get('scope') ?? '').split(' ').filter(Boolean);
    return {
      ok: true,
      request: { redirectUri, state, nonce, codeChallenge, scopes, loginHint: query.get('login_hint') },
    };
  }

  function issueCode(request: FakeAuthorizeRequest, subject: string): string | null {
    const account = options.accounts.find((a) => a.subject === subject);
    if (!account) return null;
    const code = randomToken();
    codes.set(code, { ...request, account, expiresAt: now().getTime() + CODE_LIFETIME_MS });
    return code;
  }

  async function redeem(request: ExchangeRequest): Promise<PendingCode> {
    if (request.clientId !== DEMO_CLIENT_ID) throw new FakeOidcError('invalid_client');
    const pending = codes.get(request.code);
    // Un solo intento por código, salga bien o mal.
    codes.delete(request.code);
    if (
      !pending ||
      pending.expiresAt <= now().getTime() ||
      pending.redirectUri !== request.redirectUri ||
      (await pkceChallenge(request.codeVerifier)) !== pending.codeChallenge
    ) {
      throw new FakeOidcError('invalid_grant');
    }
    return pending;
  }

  function sign(pending: PendingCode) {
    const issuedAt = Math.floor(now().getTime() / 1000);
    return new SignJWT({
      email: pending.account.email.toLowerCase(),
      email_verified: true,
      hd: domain,
      nonce: pending.nonce,
      name: pending.account.name,
    })
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuer(GOOGLE_AUTH_ORIGIN)
      .setAudience(DEMO_CLIENT_ID)
      .setSubject(pending.account.subject)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + 3600)
      .sign(privateKey);
  }

  const exchange = async (request: ExchangeRequest) => sign(await redeem(request));

  async function exchangeForAccess(request: ExchangeRequest): Promise<FakeAccessGrant> {
    const pending = await redeem(request);
    const accessToken = `demo-acceso-${randomToken()}`;
    accessTokens.set(accessToken, {
      subject: pending.account.subject,
      scopes: pending.scopes,
      expiresAt: now().getTime() + ACCESS_TOKEN_LIFETIME_MS,
    });
    return {
      idToken: await sign(pending),
      accessToken,
      expiresInSeconds: ACCESS_TOKEN_LIFETIME_MS / 1000,
      scopes: [...pending.scopes],
    };
  }

  function accessTokenSubject(accessToken: string, scope: string): string | null {
    const granted = accessTokens.get(accessToken);
    if (!granted || granted.expiresAt <= now().getTime() || !granted.scopes.includes(scope)) return null;
    return granted.subject;
  }

  return {
    accounts: options.accounts,
    keys,
    checkAuthorize,
    issueCode,
    exchange,
    exchangeForAccess,
    accessTokenSubject,
  };
}
