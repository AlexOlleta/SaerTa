# ADR 0001 · Base del proyecto

- Estado: aceptado · 2026-12-24

## Decisión

- **SvelteKit con TypeScript estricto**, en un monorepo de pnpm: la lógica pura, los adaptadores de Google y los almacenes van en paquetes aparte (`@saerta/*`), que se prueban sin la web.
- **Login con Google** (OpenID Connect con PKCE), solo para cuentas del dominio del centro. Los demás permisos se piden al usarlos (ADR 0006).
- **Modo demo** con datos inventados y un Google falso, para desarrollar y probar sin cuentas reales.
- **Controles de calidad desde el principio:** escáner de datos personales, gitleaks, cobertura, mutación y accesibilidad (`docs/estandares.md`).
- **Puerto 5174 y cookies con nombre propio:** las cookies de `localhost` no distinguen el puerto y, con el mismo nombre, entrar en otra app cerraría la sesión de esta.
- **Sin perfiles, base de datos ni infraestructura:** cada docente ve solo lo que Google le deja ver a su cuenta.

## Consecuencias

- Se puede probar entero sin credenciales de Google.
- Lo que deba conservarse va en ficheros locales (ADR 0002).
