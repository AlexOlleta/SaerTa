# Fase 4 · Vuelta a Classroom

Objetivo: llevar a Classroom lo validado en la fase 3. Dos partes:

- **4a · Panel de copia.** Hecha con datos inventados (2026-12-25). Falta probarla con la clase de pruebas.
- **4b · Extensión de Chrome** (ADR 0005 y 0010). Rúbrica y nota, hechas y probadas en Chrome con la clase de pruebas (2026-12-25), con y sin adjuntos y con y sin rúbrica. Comentarios programados, pendientes.

## 4a · Panel de copia

**Publicar en Classroom** (`…/tareas/{tarea}/devolucion`), tercer paso de la corrección (`fase-3.md`):

- Solo salen los trabajos **validados**, con su nombre y en el orden de la clase. Los nombres se leen de Classroom y no se guardan.
- De cada uno: enlace a su entrega, puntos de cada criterio, nota y comentario. La nota y el comentario se copian con un botón.
- **Lista por fases** (2026-12-30, a prueba): cada alumno sale una sola vez, en la fase en la que está. Al rellenar o devolver, pasa solo a la siguiente. Las fases vacías no salen.
- Cada trabajo es **una línea que se despliega**, igual en todas las fases. En ella: nombre, enlaces y, tras una barra, si lleva rúbrica, nota (el número) y comentario; en gris y sin fondo, lo que no lleva.
- El borde izquierdo dice cómo está en Classroom: gris, sin poner; verde, todo coincide; rojo, algo es distinto, está a medias o hay que mirarlo (otra entrega, rúbrica cambiada, comentario dudoso, validado otra vez). Las rojas se abren solas.
- La app no escribe en Classroom. El docente lo pone allí, en borrador, y lo devuelve cuando quiera.

### Fases

Se mira en este orden; vale la primera que se cumple:

| Fase | Quién entra | Qué se hace |
| --- | --- | --- |
| **Hay que mirar** | Entrega posterior, rúbrica cambiada, comentario dudoso, o ya devuelto con nota o rúbrica que no coinciden | Lo resuelve el docente; no se envía desde aquí |
| **Por poner en borrador** | Falta la nota o la rúbrica en Classroom, o es distinta | Casilla en cada ficha, marcadas de entrada. **Rellenar en Classroom**; como opción secundaria, **Enviar solo el comentario** |
| **Listos para devolver** | Queda por enviar el comentario, la nota o las dos cosas | Casilla en cada ficha y **Devolver**, que abre el repaso |
| **Ya enviados** | No queda nada por enviar, también lo devuelto en Classroom con nota sin validarlo aquí | Plegada |

- Quien solo lleva comentario va directo a «Listos para devolver».
- Una nota distinta en Classroom no está en «Hay que mirar»: la extensión pregunta antes de sustituirla. La ficha lo avisa.
- Lo que la extensión no puede rellenar (por ejemplo, sin poder leer la rúbrica) sigue en «Por poner en borrador», con el aviso de que va a mano.
- Las notas puestas en Classroom (ADR 0013) salen en «Listos para devolver» con una nube en el hueco del lápiz; si no se pueden enviar, en «Hay que mirar».
- Lo programado lleva una etiqueta en su ficha mientras Chrome lo tiene preparado.
- Sin la extensión se ven las mismas fases, sin casillas ni botones de envío.

### Comprobación

- La app lee de Classroom la nota y la rúbrica, también en borrador, y dice si coinciden con lo validado: coincide, distinto o sin poner.
- En la rúbrica se comparan los puntos, no el nivel: Classroom admite escribir los puntos y [elige él el nivel](https://support.google.com/edu/classroom/answer/9335428). Si el criterio no lleva puntos, se compara el nivel.
- Los comentarios privados no se pueden leer por la API, ni saber si hay alguno (comprobado en su definición del 2026-12-15): por eso, si se pone a mano, hay que decirlo.

### Comentario puesto

- El botón **Comentario puesto** solo sale si hay un comentario sin publicar: la nota, la rúbrica y la devolución se comprueban en Classroom. Se puede deshacer.
- El trabajo pasa a «Ya enviados» cuando el comentario está puesto y la nota, si tiene, devuelta.
- Se guarda cuándo, junto a la corrección (ADR 0009).
- Su comentario ya no se envía desde «Devolver en Classroom», y si estaba programado, la entrega sale de la tanda: si no, llegaría dos veces. La nota sí se puede devolver.
- Si después se valida otra vez, vuelve a la lista con un aviso y sin marcar para enviar: el comentario puede estar ya publicado y no se puede borrar.
- Si la corrección ha cambiado en otra pestaña, no se marca: lo copiado sería lo anterior.

### Criterios de aceptación

- [x] Lo no validado no sale: solo se dice cuántos faltan.
- [x] La comprobación distingue coincide, distinto y sin poner, también con puntos exactos.
- [x] No se puede marcar lo no validado ni una versión anterior.
- [x] Volver a validar tras poner un comentario avisa.
- [x] Cada alumno sale en una sola fase, y en la que le toca.
- [x] "No puedo ver lo de otro": clase ajena, 404, también al marcar.
- [x] La pantalla pasa axe, CSP y presupuesto de JS.
- [ ] Probado con la clase de pruebas (responsable).

## 4b · Extensión

Rellena la rúbrica y la nota en borrador, entrega a entrega. Instalación y uso en `docs/guias/extension.md`.

### Cómo es la página de Classroom

Vista el 2026-12-25 con la clase de pruebas:

- La dirección lleva clase, tarea y alumno, como el enlace que da la API.
- Cada criterio tiene un bloque con `data-criterion-id`, su código en base64, y una casilla de puntos. **Admite coma y puntos que no son de ningún nivel.**
- La nota está en un bloque con el nombre del alumno («Nombre», y con nota, «Nombre: 7 de 10»). Al cambiar la rúbrica, Classroom pone en ella la suma: por eso la nota se escribe la última.
- Lo escrito solo se guarda al salir de la casilla. Si la ventana no tiene el foco, Chrome no avisa de esa salida y Classroom **enseña el número sin guardarlo**: la extensión manda el aviso ella misma.
- Lo del alumno está en un bloque con `data-submission-id` y su nombre como título. **Sin nota, la casilla está oculta** detrás de «Sin calificación».
- La rúbrica aparece unas décimas de segundo después que el nombre y la nota: hay que esperarla.
- Deja ocultas en la página las entregas ya vistas.

### Reglas

- Solo recibe lo validado que no ofrece dudas; lo demás se cuenta como «a mano» (ADR 0010).
- Antes de cada casilla comprueba dirección y nombre. Si faltan criterios o no cuadran los máximos, no escribe nada.
- Si ya hay algo distinto puesto, avisa y espera a que se pulse «Sustituir».
- Comprueba que Classroom recoge cada cambio. Al acabar, la app vuelve a leer la nota y la rúbrica.
- Nunca pulsa «Devolver» ni toca el comentario.

### Criterios de aceptación

- [x] Rellena rúbrica y nota, también puntos exactos y una nota distinta de la suma.
- [x] No escribe si no coinciden alumno, criterios o máximos, ni sustituye sin que se pulse.
- [x] No aparece en entregas que no se han mandado.
- [x] El comentario no sale de la app hacia la extensión.
- [x] Probada instalada en Chrome con la clase de pruebas (responsable, 2026-12-25).
- [x] Probada en una tarea sin rúbrica (responsable, 2026-12-25).
- [x] Probada en una entrega con adjuntos (responsable, 2026-12-25).

### Después: publicar y devolver

En `fase-4c.md` y ADR 0011. Hasta que esté hecho, la extensión sigue sin publicar ni devolver.
