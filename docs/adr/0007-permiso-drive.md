# ADR 0007 · Permiso de lectura de Drive para descargar

- Estado: aceptado · 2026-12-24

## Contexto

Classroom dice qué ficheros hay en cada entrega, pero no da su contenido: hay que leerlo de Drive. `drive.file` solo alcanza lo que el docente elija a mano con el selector de Google, que obliga a cargar código de terceros en la página. `drive.readonly` deja leer **todo** su Drive.

## Decisión

- Se pide `drive.readonly`, **solo al ir a descargar** y con su explicación. Quien no descarga no lo concede.
- La app solo lee ficheros **adjuntos a entregas** de una tarea de una clase de la que es docente. El identificador sale siempre de Classroom, nunca del navegador.
- El token sigue solo en memoria y como mucho una hora (ADR 0006).

## Consecuencias

- Mientras dura la sesión, la app *podría* leer cualquier fichero del docente. Lo limita el código, no Google.
- Hay que habilitar Google Drive API en el proyecto y añadir el permiso.
- Si más adelante la app se usa fuera del ordenador del docente, hay que revisar esta decisión.
