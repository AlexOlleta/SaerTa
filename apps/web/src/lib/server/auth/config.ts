export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  /** Dominio de Workspace del centro, en minúsculas. */
  allowedDomain: string;
  /** Solo en modo demo: ruta del Google falso en la propia app. */
  authorizePath?: string;
}

type Env = Readonly<Record<string, string | undefined>>;

function required(env: Env, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Falta la variable de entorno ${name} (ver apps/web/.env.example)`);
  return value;
}

export function readAuthConfig(env: Env): AuthConfig {
  return {
    clientId: required(env, 'GOOGLE_CLIENT_ID'),
    clientSecret: required(env, 'GOOGLE_CLIENT_SECRET'),
    allowedDomain: required(env, 'SAERTA_DOMINIO_CENTRO').toLowerCase(),
  };
}
