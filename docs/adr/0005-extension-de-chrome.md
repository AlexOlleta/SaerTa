# ADR 0005 · Extensión propia para escribir en Classroom

- Estado: aceptado; el ADR 0011 cambia lo de devolver · 2026-12-24

## Contexto

La API de Classroom solo deja poner notas en tareas creadas por la propia app, solo permite leer las puntuaciones de rúbrica y no ofrece forma conocida de publicar comentarios privados.

## Decisión

- Una extensión de Chrome propia y pequeña, solo con acceso a `classroom.google.com` y a la app local.
- Recibe de la app **solo lo validado** por el docente (ADR 0003): nota, niveles de rúbrica y comentario.
- Notas y rúbrica quedan **en borrador**: la extensión nunca pulsa "Devolver".
- Los comentarios se escriben, validan y **programan en la app**; a su hora, la extensión los publica. Es la única acción visible para el alumnado, y solo ocurre si el docente la programó.
- La app siempre ofrece además un panel para copiar a mano.

## Consecuencias

- Un comentario privado publicado **no se puede editar ni borrar**. Por eso: comprobar clase, tarea y alumno antes de publicar, no repetir nunca uno ya enviado y, ante cualquier duda, parar y avisar.
- La publicación programada necesita el ordenador encendido, Chrome abierto, la sesión iniciada y la app en marcha. Lo que no salga a su hora queda pendiente y se avisa; no se publica con retraso sin confirmarlo.
- Puede dejar de funcionar cuando Google cambie la página: hay que detectarlo y volver al panel de copia.
- Antes de repartirla a más docentes, revisar las condiciones de uso de Google e instalarla desde la consola de administración.
