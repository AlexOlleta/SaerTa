# Copia de una tarea en Drive

Para seguir en otro ordenador, o por si este falla. Decisiones en el ADR 0015.

## Pantalla (`…/tareas/[tarea]/copia`)

- Se llega desde Descargar, con el botón «Copia en Drive». La primera vez explica el permiso y lo pide; denegarlo no desconecta Classroom.
- Al terminar de guardar o de traer sale un botón para volver a Descargar.
- Dice qué hay en este ordenador y qué hay en Drive, con su fecha y el enlace a la carpeta.
- **Guardar en Drive:** trabajos, códigos, avisos revisados, correcciones e instrucciones para la IA. Lo que no ha cambiado no se vuelve a subir, así que tras un corte se sigue pulsando otra vez.
- **Traer a este ordenador:** lo deja todo como estaba al guardar. Si aquí el número de tarea ya es de otra, cambia el código en los nombres de fichero, en los textos y en las correcciones.

## Cuándo pregunta antes

- Al guardar: si la copia de Drive no es la última que guardó o trajo este ordenador, o si aquí no hay adjuntos y en la copia sí.
- Al traer: si aquí ya hay trabajos o correcciones de la tarea.
- Con un envío programado pendiente no se puede traer: primero se cancela.

## Límites

- No es automática. Después de corregir o publicar hay que volver a guardar: una copia anterior a publicar no sabe que el comentario ya salió.
- Una tarea cada vez, y la misma cuenta de Google.
- Los adjuntos de más de 25 MB no se descargan, así que tampoco se copian.

## Criterios de aceptación

- [x] En otra carpeta (otro ordenador) queda lo mismo, también si el número de tarea está ocupado.
- [x] Nadie ve ni trae la copia de otra cuenta.
- [x] Sin confirmar no se sustituye nada, ni aquí ni en Drive.
- [x] Una copia dañada o incompleta no cambia nada en el ordenador.
- [ ] Probada con la cuenta de Google del centro.
