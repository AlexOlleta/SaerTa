import type { SessionStore } from '@saerta/data';
import type { AuthConfig } from './config';

/** Dependencias del flujo de login, inyectadas para poder probarlo sin Google. */
export interface AuthDeps {
  config: AuthConfig;
  sessions: SessionStore;
  now: () => Date;
  exchangeCode: (redirectUri: string, request: { code: string; codeVerifier: string }) => Promise<string>;
  /** Verifica la firma del ID token y devuelve sus reclamaciones. */
  verifyIdToken: (idToken: string) => Promise<Record<string, unknown>>;
}
