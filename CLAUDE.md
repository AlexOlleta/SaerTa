# SaerTa

Cuaderno del profesor conectado a Google Classroom: ver clases y tareas, descargar entregas sin nombres, corregirlas con ayuda de IA y llevar notas, rúbrica y comentarios a Classroom.

Estado: **fases 0, 1 y 2 hechas y probadas con Google** y **fase 3 y panel de copia de la 4 hechos**, falta probarlos (y el visor de la 2) con la clase de pruebas; **extensión de la fase 4 hecha y probada para rúbrica y nota**, **publicar comentarios y devolver, ahora o a una hora, hecho y probado** (`docs/specs/fase-4c.md`); **copia de una tarea en Drive hecha y probada con Google** (`docs/specs/copia-drive.md`); solo en local (modo demo: `SAERTA_MODO_DEMO=1`). Ver `docs/specs/fases.md` y `docs/specs/fase-4.md`.

## Leer antes de trabajar

- `docs/estandares.md`: normas obligatorias (datos, tests, seguridad, accesibilidad, IA).
- `docs/adr/`: decisiones tomadas. No las contradigas sin proponer un ADR nuevo.
- `docs/specs/fases.md`: alcance por fases y límites comprobados de la API de Classroom.

## Stack

Node 26 · pnpm workspaces (nunca npm) · SvelteKit (Svelte 5) + TypeScript estricto · CSS propio con los colores de SaerTa (variables en `apps/web/src/app.css`) · Zod · Vitest, Playwright + axe, MSW, Stryker. Sin base de datos ni nube por ahora (ADR 0002).

## Estructura

```
apps/web/               SvelteKit
apps/extension/         extensión de Chrome: rúbrica y nota en borrador; comentario y devolución
packages/domain/        lógica pura (login, sesión, clases, entregas, rúbricas, códigos, quitanombres, texto para la IA y nota)
packages/integrations/  adaptadores de Google (login, Classroom y lectura de Drive)
packages/data/          almacenes (sesiones y permiso de Google, en memoria; descargas y correcciones, en la carpeta local)
packages/files/         entregas a texto o imagen sin metadatos; Markdown para el visor
packages/fixtures/      datos inventados
scripts/                escáneres de datos personales y de secretos, logo
docs/                   adr, specs, guias, estándares
```

## Comandos

- `pnpm install` · `pnpm --filter @saerta/web dev` (puerto 5174)
- `pnpm run extension` · compila la extensión en `apps/extension/dist` (guía: `docs/guias/extension.md`)
- `pnpm run logo` · vuelve a crear logo, favicon e iconos desde `scripts/lib/logo.mjs`
- `pnpm test` · tests de `scripts/` y Vitest; `pnpm run test:cobertura` con umbrales
- `pnpm run mutacion` · Stryker sobre el login, la sesión, las entregas, el quitanombres y la nota (umbral 90 %)
- `pnpm run e2e` · Playwright + axe contra la compilación (rutas en `apps/web/e2e/rutas.ts`)
- `pnpm run typecheck` · `pnpm run lint` / `pnpm run formatear` (Biome)
- `pnpm run escanear --all` · datos personales en todo el proyecto
- `pnpm run secretos` · gitleaks sobre lo preparado; necesita git

## Reglas de oro

1. **Nunca datos reales en el proyecto**: ni nombres, ni correos, ni trabajos del alumnado. Solo `packages/fixtures/` y dominios `example.com` / `.test`. Lo descargado de Classroom va siempre fuera de esta carpeta.
2. Spec → test → código.
3. Permisos siempre en el servidor, con test de "no puedo ver lo de otro".
4. **La IA solo ayuda a corregir y nunca decide**: ninguna nota, nivel de rúbrica o comentario sale de la app sin que el docente lo valide (ADR 0003).
5. A una IA no llega nada con la identidad del alumnado: códigos en vez de nombres (ADR 0004).
6. Nada de `--no-verify`. Un falso positivo del escáner se arregla en el escáner, con su test.
7. **La IA no hace commits ni push**: los hace el responsable.
8. Ficheros < 300 líneas; textos de interfaz en español; código en inglés.
