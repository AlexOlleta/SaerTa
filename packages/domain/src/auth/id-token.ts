import { z } from 'zod';

/** Emisores válidos de los ID token de Google. */
export const GOOGLE_ISSUERS: readonly string[] = ['https://accounts.google.com', 'accounts.google.com'];

const claimsSchema = z.object({
  iss: z.string(),
  aud: z.string(),
  sub: z.string().min(1),
  exp: z.number(),
  email: z.string().min(3),
  email_verified: z.boolean(),
  hd: z.string().optional(),
  nonce: z.string().optional(),
  name: z.string().optional(),
});

export interface Identity {
  /** Identificador estable de la cuenta de Google (`sub`). */
  subject: string;
  email: string;
  name: string | null;
}

export type ClaimsRejection =
  | 'invalid_claims'
  | 'wrong_issuer'
  | 'wrong_audience'
  | 'expired'
  | 'nonce_mismatch'
  | 'email_not_verified'
  | 'wrong_domain';

export type ClaimsResult = { ok: true; identity: Identity } | { ok: false; reason: ClaimsRejection };

export interface ClaimsExpectations {
  clientId: string;
  /** Dominio de Workspace del centro: solo sus cuentas pueden entrar. */
  allowedDomain: string;
  /** `nonce` enviado al iniciar el login. */
  nonce: string;
  now: Date;
}

function requireValue(name: string, value: string): string {
  const trimmed = value.trim();
  if (trimmed === '') throw new Error(`checkIdTokenClaims: ${name} is not configured`);
  return trimmed;
}

/**
 * Comprueba las reclamaciones de un ID token de Google cuya firma ya se ha verificado.
 * Solo admite cuentas verificadas del dominio del centro (`hd` y correo) (ADR 0001).
 */
export function checkIdTokenClaims(raw: unknown, expected: ClaimsExpectations): ClaimsResult {
  const clientId = requireValue('clientId', expected.clientId);
  const domain = requireValue('allowedDomain', expected.allowedDomain).toLowerCase();
  const nonce = requireValue('nonce', expected.nonce);

  const parsed = claimsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'invalid_claims' };
  const claims = parsed.data;

  if (!GOOGLE_ISSUERS.includes(claims.iss)) return { ok: false, reason: 'wrong_issuer' };
  if (claims.aud !== clientId) return { ok: false, reason: 'wrong_audience' };
  if (claims.exp * 1000 <= expected.now.getTime()) return { ok: false, reason: 'expired' };
  if (claims.nonce !== nonce) return { ok: false, reason: 'nonce_mismatch' };
  if (!claims.email_verified) return { ok: false, reason: 'email_not_verified' };

  const email = claims.email.toLowerCase();
  if (claims.hd?.toLowerCase() !== domain || !email.endsWith(`@${domain}`)) {
    return { ok: false, reason: 'wrong_domain' };
  }

  return { ok: true, identity: { subject: claims.sub, email, name: claims.name ?? null } };
}
