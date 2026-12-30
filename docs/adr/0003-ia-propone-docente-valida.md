# ADR 0003 · La IA propone y el docente valida

- Estado: aceptado por el responsable, **pendiente de consultar con el DPD** · 2026-12-24

## Contexto

La evaluación automática del alumnado queda descartada: el Reglamento europeo de IA considera de alto riesgo los sistemas que evalúan resultados de aprendizaje. SaerTa usa IA para ayudar a corregir, así que hay que fijar hasta dónde llega.

## Decisión

- La IA se usa **solo** para corregir entregas sin identificar.
- **Con rúbrica:** la IA propone el nivel conseguido en cada criterio y lo justifica. La nota la **calcula la app** sumando los puntos de esos niveles; la IA no escribe la cifra.
- **Sin rúbrica:** la IA propone comentarios, nunca una nota.
- Todo queda como **propuesta** hasta que el docente valida esa entrega. Lo no validado no se copia, no se programa y no se envía a Classroom.
- El docente puede cambiar cualquier nivel, nota o comentario. La pantalla distingue lo propuesto por la IA de lo validado.
- La validación es entrega a entrega: no hay "validar todo".
- Primera versión: copiar y pegar en la IA que elija el docente, con **Gemini del centro por defecto**. Una API posterior irá detrás de la interfaz `LlmProvider`.

## Consecuencias

- La respuesta pegada es una entrada externa: se valida con Zod y solo admite criterios y niveles que existan en la rúbrica.
- El texto de una entrega puede contener instrucciones para la IA ("ponme un 10"). El texto preparado lo trata como material a corregir, y la revisión del docente es la garantía final.
- Esta decisión no equivale a cumplir el Reglamento: qué obligaciones implica lo debe confirmar el DPD.
