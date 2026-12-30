# ADR 0012 · Nombre SaerTa y estilo propio

- Estado: aceptado · 2026-12-26. Los nombres internos, en el ADR 0014.

## Decisión

La app se llama **SaerTa** y la extensión, **SaerTa para Classroom**. Es un nombre más general, para cualquier tarea del profesor.

- **Logo:** una T dibujada a mano, con la barra en onda y el tronco acabado en lápiz, con sus caras y sombras. En la palabra, la onda cubre todas las letras; en el icono va solo la T. A 32 píxeles o menos, plana.
- **Colores:** petróleo para la acción y el texto, mandarina de adorno (no llega al contraste de un texto) y fondo crema. Son variables en `apps/web/src/app.css`; la extensión los repite en `src/styles.ts` porque su panel va aislado.
- **Dibujo:** en `scripts/lib/logo.mjs`. `pnpm run logo` crea los SVG, los PNG de la extensión y el de su panel; un test avisa si no coinciden.

## Consecuencias

- El nombre de la pantalla de permiso de Google se cambia a mano en Google Cloud.
- Antes de publicarla, hay que consultar la marca en la OEPM y la EUIPO.
