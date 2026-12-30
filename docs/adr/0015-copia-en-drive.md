# ADR 0015 · Copia de una tarea en el Drive del docente

- Estado: aceptado, a petición del responsable · 2026-12-30. Amplía los ADR 0002, 0008 y 0009.

## Contexto

Lo descargado y corregido solo está en un ordenador: si se cambia de equipo, hay que empezar de nuevo. El docente ya tiene los trabajos originales en su Drive del centro.

## Decisión

- La app sigue trabajando con la carpeta local. La copia es **opcional, a mano y por tarea**: se guarda y se trae con un botón.
- Se pide `drive.file`, solo al usar la copia. Con él, la app solo puede cambiar o borrar **lo que ella misma ha creado**. El de lectura (ADR 0007) no hace falta para la copia.
- En Drive queda como en el ordenador: `SaerTa/T01 · Tarea/` con los trabajos y `SaerTa/_no-compartir/` con los códigos y las correcciones. **Nunca nombres** del alumnado puestos por la app.
- Se descarta el espacio oculto de Drive (`drive.appdata`): pide otro permiso y el docente no podría ver ni bajar su copia a mano.
- No se sustituye nada sin confirmarlo: ni una copia que no salió de este ordenador, ni el trabajo local al traerla. Lo que sobra en Drive va a la papelera, no se borra.
- Los envíos programados no se copian: saldrían dos veces.

## Consecuencias

- Las notas y los comentarios salen del ordenador hacia la cuenta del centro. **Hay que contárselo al DPD** antes de usarlo con alumnado real.
- Quien tenga acceso a la carpeta de Drive ve los trabajos con código y, si se comparte entera, también las notas.
- No es una sincronización: gana la última copia guardada, y no se mezclan dos versiones.
