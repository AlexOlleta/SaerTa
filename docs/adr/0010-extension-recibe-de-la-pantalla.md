# ADR 0010 · La extensión recibe los datos de la pantalla «Pasar a Classroom»

- Estado: aceptado; el ADR 0011 cambia lo del comentario · 2026-12-25

## Contexto

La extensión (ADR 0005) necesita lo validado. Pedírselo al servidor obligaría a abrir una dirección nueva y a emparejarla con una clave.

## Decisión

- La pantalla **Pasar a Classroom** entrega los trabajos a la extensión cuando el docente pulsa el botón. Sin servicio nuevo, claves ni cookies.
- Solo van dirección de la entrega, nombre, puntos por criterio y nota. **El comentario no.**
- La extensión los guarda en `chrome.storage.session`: en memoria, hasta cerrar Chrome o mandar otra tanda. A cada página de Classroom solo le llega el trabajo de esa entrega y el nombre del siguiente.
- Solo tiene acceso a `classroom.google.com` y a `localhost:5174`.
- El docente pulsa en cada entrega. No hay «rellenar todas».

## Consecuencias

- Lo que no es seguro se hace a mano: entregas ya devueltas, rúbrica cambiada o entrega posterior a la corrección.
- La extensión depende de cómo es la página de Classroom. Antes de escribir comprueba clase, tarea, alumno, criterios y máximos; si algo no cuadra, no escribe.
- La comprobación que vale es la de la app, que lee de Google lo guardado.
