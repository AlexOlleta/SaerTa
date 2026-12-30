# apps/web

App SvelteKit 3 (Svelte 5 con runas).

- Textos de interfaz solo en `src/lib/i18n/es.ts`, usados con `t('clave')`. Nada de texto suelto en componentes.
- Imports internos con `#lib/...` y extensión. La conexión con servicios reales va en `src/server/*.server.ts` (`#server/...`); la lógica, en `src/lib/server/` con dependencias inyectadas y tests.
- Variables de entorno en `src/env.ts`, leídas desde `$app/env/private`. Para desarrollar, copia `.env.example` como `.env.local`.
- Todas las rutas exigen sesión salvo las de `isPublicPath` (`src/lib/server/auth/session.ts`). Una ruta pública nueva necesita su test.
- Redirecciones a otros dominios solo con `redirect(..., { external: [origen] })` y una lista cerrada.
- Seguridad: la CSP y las cabeceras viven en `src/lib/server/security-headers.ts`. No añadir `unsafe-inline` ni `unsafe-eval`.
- Lo no permitido no existe: un recurso ajeno da el mismo 404 que uno inexistente. Con sesión, `Cache-Control: private, no-store` (hooks).
- Formularios: funcionan sin JS y se mejoran con `use:enhance`.
- Cookies con nombre propio (`teacher`): en localhost conviven con las de otras apps (ADR 0001).
- Modo demo (`SAERTA_MODO_DEMO=1`): Google falso en `/demo/google/authorize`. Los E2E corren así; para entrar, `conectarComo(page, docente)` de `e2e/cuentas.ts`.
- Classroom: las páginas leen con `readClassroom` (`#server/classroom.server.ts`), que se encarga del permiso, el 404 de lo ajeno y los fallos. El token vive solo en memoria (ADR 0006) y no se pasa a las páginas.
- Cada ruta nueva se añade a `e2e/rutas.ts`: así pasa por axe, CSP y presupuesto de 100 KB de JS.
- TypeScript 6 aquí (svelte-check aún no admite TS 7). Comprobar con `pnpm run check`.
