# ADR 0013 · Devolver las notas en borrador puestas en Classroom

- Estado: aceptado, a petición del responsable · 2026-12-29
- Amplía el ADR 0011, que solo dejaba devolver lo validado en la app.

## Contexto

Una tarea puede tener notas en borrador que el docente ha puesto directamente en Classroom, o en otro ordenador. Devolverlas con la extensión obligaba a validarlas otra vez en SaerTa.

## Decisión

- Una nota en borrador en Classroom **ya es una decisión del docente**: se puede devolver con la extensión sin validarla en la app.
- **No se da por validada.** Sale con una nube, «Puesta en Classroom», en el hueco del lápiz (desde el 2026-12-30; antes, en un apartado propio), y no se guarda como corrección. Para cambiarla, se cambia en Classroom.
- Una vez devuelta, se sigue viendo en «Ya enviados», con su nota y sin poder enviarla otra vez.
- El repaso con nombre y nota, y la confirmación, siguen siendo obligatorios.
- Si la entrega también está validada en la app, manda lo validado, como hasta ahora.
- Si algo cambia en Classroom entre el repaso y el envío (nota, rúbrica o entrega nueva), no sale nada.
- Si el alumno ha entregado después de ponerse la nota, o ya se le devolvió con esa misma nota, se enseña con un aviso y no se puede enviar desde aquí.
- Con entregas validadas en la misma tarea, las de Classroom salen **sin marcar**: nadie devuelve por descuido algo que no estaba corrigiendo aquí.

## Consecuencias

- No cambia el ADR 0003: lo que propone la IA sigue sin salir si no se valida.
- La app no sabe si hay un comentario privado en Classroom: su API no lo da. Estas entregas salen solo con nota.
- Se pide a Classroom también el historial de notas, con el mismo permiso, para saber cuándo se puso cada una.
