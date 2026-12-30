# Fase 0 · Base

Estado: **hecha en local con datos inventados** (2026-12-24). Falta probar el login con una cuenta real del centro.

Objetivo: una app que arranca en local, con login y datos inventados, sobre la que construir la fase 1.

## Alcance

- Monorepo pnpm con su estructura, normas y controles (ADR 0001).
- Login con Google para cuentas del centro y sesión de 12 h como máximo y 2 h de inactividad.
- Modo demo: Google falso con docentes inventados, solo con dominios `.test`.
- Inicio con el nombre del docente y el aviso de modo demo.

Fuera: leer Classroom (fase 1), base de datos, despliegue, perfiles.

## Criterios de aceptación

- [x] Sin sesión, cualquier página lleva a `/acceso`.
- [x] En modo demo se entra eligiendo un docente inventado, se ve su nombre y se sale.
- [x] Una cuenta de otro dominio no entra.
- [x] Las cookies tienen nombre propio, para no chocar con otras apps en localhost.
- [x] Todas las rutas pasan axe, CSP con nonce, cabeceras de seguridad y ≤ 100 KB de JS.
- [x] Tipos, Biome, tests con cobertura, mutación y escáner de datos personales en verde.
- [x] Guía para crear el cliente OAuth y probar con una cuenta real.

## Pendiente del responsable

- [x] Crear el cliente OAuth (`docs/guias/cliente-oauth-google.md`) para probar con una cuenta real.
- [x] Preparar una clase de prueba en Classroom, con cuentas de prueba, para la fase 1.
- [ ] Consultar el ADR 0003 con el DPD antes de corregir trabajos de alumnado real.
- [ ] Decidir cuándo se crea el repositorio git; hasta entonces no actúan los hooks, la CI ni la revisión ciega.
