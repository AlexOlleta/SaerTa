# Checklist de revisión independiente

El revisor marca cada punto que el diff incumpla. Un solo incumplimiento es `VEREDICTO: NO APTO`.

## Datos y secretos

- [ ] No hay datos personales reales: nombres, correos, DNI/NIE, teléfonos, IBAN, direcciones ni fotos.
- [ ] Los correos de ejemplo usan dominios reservados (`example.com`, `example.org`, `*.example`, `*.test`, `*.invalid`).
- [ ] No hay secretos, tokens, claves ni ficheros `.env` (salvo `.env.example` sin valores reales).
- [ ] Los logs y mensajes de error no incluyen nombres, correos ni contenido de observaciones.
- [ ] Ninguna marca `datos-sensibles:ignorar` oculta un dato real.

## Forma de trabajar

- [ ] Todo código nuevo o cambiado tiene tests que lo cubren, y los tests comprueban comportamiento (no solo que no falle).
- [ ] Ficheros de menos de 300 líneas; funciones pequeñas.
- [ ] Código en inglés y textos de interfaz en español. Los scripts de `scripts/` pueden estar en español.
- [ ] TypeScript estricto: sin `any` explícito ni `@ts-ignore` sin justificar.
- [ ] No contradice ningún ADR de `docs/adr/` sin proponer uno nuevo.
- [ ] Nada salta la puerta de commits (`--no-verify`, desactivar hooks, tests saltados con `.skip`/`.only`).

## Seguridad

- [ ] Los permisos se comprueban en el servidor, por recurso, y hay un test de "no puedo ver lo de otro".
- [ ] Toda entrada externa (formularios, APIs, Google, respuestas pegadas de una IA) se valida con Zod.
- [ ] Nada propuesto por una IA se guarda como nota, se programa ni se envía sin validación del docente (ADR 0003).
- [ ] Nada con la identidad del alumnado se incluye en lo que se copia para una IA (ADR 0004).
- [ ] Ámbitos OAuth mínimos; sin claves de cuentas de servicio descargadas.
- [ ] Dependencias nuevas justificadas; instaladas con pnpm (nunca npm ni yarn).

## Accesibilidad y rendimiento (si toca interfaz)

- [ ] Usable con teclado, foco visible, etiquetas en controles, contraste AA, información no solo por color.
- [ ] Sin librerías pesadas en el cliente; JavaScript inicial dentro de presupuesto (≤ 100 KB por ruta).
