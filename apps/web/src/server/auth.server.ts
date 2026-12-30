// Conexión del login con Google (o el Google falso del modo demo) y el almacén de sesiones.
// Se crea al arrancar el servidor (`init` en hooks.server.ts), nunca al compilar.
import { InMemorySessionStore } from '@saerta/data';
import { createIdTokenVerifier, exchangeCode } from '@saerta/integrations';
import { readAuthConfig } from '#lib/server/auth/config.ts';
import type { AuthDeps } from '#lib/server/auth/deps.ts';
import { readDemoConfig } from '#lib/server/demo/config.ts';
import { createDemo, type Demo } from '#lib/server/demo/demo.ts';
import * as env from '$app/env/private';

let deps: AuthDeps | null = null;
let demo: Demo | null = null;

function createAuthDeps(): AuthDeps {
  const config = readAuthConfig(env);
  const { clientId, clientSecret } = config;
  return {
    config,
    sessions: new InMemorySessionStore(),
    now: () => new Date(),
    exchangeCode: (redirectUri, request) => exchangeCode({ clientId, clientSecret, redirectUri }, request),
    verifyIdToken: createIdTokenVerifier({ clientId }),
  };
}

/** Lee y valida la configuración. Lanza (y el servidor no arranca) si falta algo obligatorio. */
export async function initAuth(): Promise<void> {
  if (deps) return;
  const demoConfig = readDemoConfig(env);
  if (demoConfig) {
    demo = await createDemo(demoConfig, { sessions: new InMemorySessionStore() });
    deps = demo.deps;
    console.warn('modo demo: datos inventados y Google falso (docs/specs/fase-0.md)');
    return;
  }
  deps = createAuthDeps();
}

export function getAuthDeps(): AuthDeps {
  if (!deps) throw new Error('initAuth() no se ha ejecutado');
  return deps;
}

/** Los datos inventados y el Google falso; `null` si el modo demo está apagado. */
export function getDemo(): Demo | null {
  return demo;
}
