# ADR 0004 · Entregas con código en vez de nombre

- Estado: aceptado · 2026-12-24

## Decisión

- Cada entrega se descarga con un código (`T01-A07.pdf`). El nombre original del fichero no se usa: suele llevar el nombre del alumno, sobre todo cuando Classroom hace una copia por estudiante.
- Los códigos se reparten al azar en cada tarea: no siguen el orden alfabético de la lista ni se repiten entre tareas.
- La relación código-alumno se queda en la app y nunca se incluye en lo que se copia para una IA.
- En ficheros con texto se sustituyen también los nombres y correos de la lista de clase.
- En fotos y escaneos no se busca el nombre: se **avisa** al docente antes de usarlos. No afecta a la corrección, pero sigue siendo un dato personal si llega a una IA externa.
- Se quitan los metadatos (autor, ubicación) cuando el formato lo permita.

## Consecuencias

- Es seudonimización, no anonimato completo: la app puede deshacerla y un trabajo puede identificar a su autor por lo que cuenta.
- El enlace a la carpeta de Drive muestra los nombres: sirve para consultar, no para llevar trabajos a una IA.
