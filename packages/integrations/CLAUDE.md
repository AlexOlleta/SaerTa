# @saerta/integrations

Adaptadores de Google y, más adelante, IA.

- Toda respuesta externa se valida con Zod antes de salir del adaptador; errores sin el cuerpo de la respuesta.
- Tests de contrato con respuestas inventadas (MSW). Nunca respuestas reales grabadas.
- Drive: nunca se pide el nombre del fichero, que suele ser el del alumno (ADR 0007).
- La IA solo a través de `LlmProvider` y siempre tras el anonimizador (ADR 0003 y 0004).
- Cobertura mínima 85 %.
