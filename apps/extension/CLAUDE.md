# @saerta/extension

Extensión de Chrome (ADR 0005 y 0010): pone en Classroom, en borrador, la rúbrica y la nota validadas; y, en una tanda confirmada, publica el comentario y devuelve (ADR 0011).

- `pnpm run extension` la compila en `dist/`; instalación en `docs/guias/extension.md`.
- `plan.ts` y `queue.ts`: lógica pura con tests. `page.ts` (rellenar) y `send-page.ts` (enviar): lo único que conoce la página de Classroom. Si Google la cambia, se arregla ahí.
- `batch.ts` (lógica pura) y `sender.ts` (segundo plano): la tanda. Se anota antes de cada pulsación sin vuelta atrás.
- `planner.ts`: envíos a una hora. Pregunta a la app antes de empezar; si no contesta, no envía.
- Solo publica o devuelve en la pestaña de la tanda. Ante cualquier duda, no pulsa.
- Se prueba con `apps/web/e2e/extension.test.ts` y `envio.test.ts`, contra un Classroom inventado.
