import type { Config } from '@sveltejs/kit/vite';

type CspDirectives = NonNullable<NonNullable<Config['csp']>['directives']>;

/**
 * CSP estricta (docs/estandares.md, 5). SvelteKit añade el nonce a `script-src` y `style-src`
 * en cada respuesta (`mode: 'nonce'`), así que aquí nunca se permite código en línea.
 */
/**
 * Hash del atributo `style` fijo del anunciador de rutas de SvelteKit (`#svelte-announcer`,
 * accesibilidad). Si SvelteKit lo cambia, `e2e/seguridad.test.ts` detecta la violación de la CSP.
 */
export const ROUTE_ANNOUNCER_STYLE_HASH = 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=';

export const cspDirectives = {
  'default-src': ['self'],
  'script-src': ['self'],
  'style-src': ['self'],
  'style-src-attr': ['unsafe-hashes', ROUTE_ANNOUNCER_STYLE_HASH],
  'img-src': ['self', 'data:'],
  'font-src': ['self'],
  'connect-src': ['self'],
  'object-src': ['none'],
  'base-uri': ['none'],
  'form-action': ['self'],
  'frame-ancestors': ['none'],
  'upgrade-insecure-requests': true,
} satisfies CspDirectives;

/** Cabeceras que se añaden a todas las respuestas en `hooks.server.ts`. */
export const securityHeaders = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'x-frame-options': 'DENY',
} as const;

export function applySecurityHeaders(headers: Headers): void {
  for (const [name, value] of Object.entries(securityHeaders)) {
    headers.set(name, value);
  }
}
