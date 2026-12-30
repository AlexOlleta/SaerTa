# SaerTa

Cuaderno del profesor conectado a Google Classroom: ver clases y tareas, descargar entregas sin nombres, corregirlas con ayuda de IA y llevar el resultado a Classroom. El docente valida siempre.

**Estado:** ve clases, tareas, entregas y rúbricas y descarga los trabajos con código en vez de nombre (probado con Google). Ayuda a corregirlos con la IA que elija el docente (probado con datos inventados). Ver [fases](docs/specs/fases.md) y [decisiones](docs/adr/).

## Probarlo con datos inventados

Requisitos: Node 26 y pnpm.

```powershell
pnpm install
```

Crea `apps/web/.env.local` con:

```
SAERTA_MODO_DEMO=1
SAERTA_DOMINIO_CENTRO=centro.test
```

```powershell
pnpm --filter @saerta/web dev
```

Abre <http://localhost:5174> y entra con un docente inventado.

## Probarlo con tu cuenta

Sigue la [guía del cliente OAuth](docs/guias/cliente-oauth-google.md).

## Comprobaciones

`pnpm run test:cobertura`, `pnpm run typecheck`, `pnpm run lint`, `pnpm run e2e`, `pnpm run mutacion` y `pnpm run escanear --all`. Para los E2E hace falta una vez:

```powershell
pnpm --filter @saerta/web exec playwright install chromium
```
