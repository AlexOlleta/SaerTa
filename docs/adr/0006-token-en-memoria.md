# ADR 0006 · El permiso de Google, en memoria durante la sesión

- Estado: aceptado · 2026-12-24.

## Contexto

Lo más estricto sería usar el token en una sola petición. Pero aquí se navega por clases, tareas y entregas: pasar por Google en cada página sería incómodo, y guardar copias en disco obligaría a proteger más datos del alumnado.

## Decisión

- El token de acceso se guarda **solo en la memoria del servidor**, ligado a la sesión, y como mucho lo que dure (una hora). Nunca en disco, cookies ni registros, y nunca llega al navegador.
- **No se pide token de refresco.** Al caducar se vuelve a pasar por Google, que no pregunta si el permiso ya está dado.
- Se borra al cerrar o caducar la sesión.
- Una cookie sin datos (`teacher_classroom`) recuerda que ya se conectó, para no enseñar otra vez la explicación.
- Clases, tareas y entregas se leen en directo y no se guardan.

## Consecuencias

- Una página puede tardar lo que tarde Google.
- Sin conexión o sin permiso no se ve nada. La descarga de la fase 2 sí guardará ficheros (ADR 0002).
