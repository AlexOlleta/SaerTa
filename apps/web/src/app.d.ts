// Ver https://svelte.dev/docs/kit/types#app.d.ts
import type { SessionUser } from '#lib/server/auth/session.ts';

declare global {
  namespace App {
    interface Locals {
      user: SessionUser | null;
      /** Token de la cookie de sesión, solo con sesión activa. Nunca se envía a las páginas. */
      sessionToken: string | null;
    }
  }
}
