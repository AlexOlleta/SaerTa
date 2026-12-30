# Fases de SaerTa

| Fase | Contenido | Estado |
| ---- | --------- | ------ |
| 0 · Base | Stack, estilos, login, modo demo y controles de calidad | Hecha y probada con Google (`fase-0.md`) |
| 1 · Clases y tareas | Mis clases → tareas → entregas con su estado, rúbrica y enlace a Drive. Solo lectura. Prueba con una clase real de pruebas | Hecha y probada con Google (`fase-1.md`) |
| 2 · Descarga sin nombres | Docs, PDF, Word e imágenes con código (ADR 0004) | Hecha y probada con Google; el visor, con datos inventados (`fase-2.md`) |
| 3 · Corrección con IA | Texto preparado con enunciado y rúbrica, respuesta pegada, propuesta y validación (ADR 0003) | Hecha con datos inventados; falta la prueba real (`fase-3.md`) |
| 4 · Vuelta a Classroom | Panel de copia; después, extensión con rúbrica, nota, comentarios y devolución (ADR 0005 y 0011) | Hecha y probada con Google: rellenar, publicar y devolver, ahora o a una hora (`fase-4.md`, `fase-4c.md`) |
| 5 · Más adelante | Respuestas de Forms, API de IA, tareas distintas por alumnado, rutas de aprendizaje | Por definir |

## Límites de la API de Classroom (consultados el 2026-12-24)

| Qué | API |
| --- | --- |
| Leer clases, tareas, entregas y rúbricas | Sí |
| Poner nota, también en borrador | Solo en tareas creadas por el mismo proyecto de Google Cloud |
| Poner puntuaciones de rúbrica | No, solo leerlas |
| Crear o cambiar rúbricas | Exige Education Plus |
| Comentarios privados | Sin método conocido; hay una petición abierta a Google |
| Comentar en un documento de Drive | Sí, sobre el documento entero |

Fuentes: [notas](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork.studentSubmissions/patch), [rúbricas](https://developers.google.com/workspace/classroom/guides/key-concepts/grades), [límites de rúbricas](https://developers.google.com/workspace/classroom/rubrics/limitations), [comentarios](https://issuetracker.google.com/issues/36882823), [Drive](https://developers.google.com/workspace/drive/api/guides/manage-comments).

## Por decidir

- Copia de una tarea en Drive (`copia-drive.md`, ADR 0015): hecha y probada con Google (2026-12-30).
- Los códigos, en el ADR 0008; las correcciones, en el ADR 0009.
- Forms: las respuestas no están en la carpeta de Drive de la tarea y necesitan su propia API (fase 5).
