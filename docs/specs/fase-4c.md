# Fase 4c · Publicar y devolver

Estado: **hecha** (2026-12-26). «Devolver ahora» y programar, probados con Google por el responsable. Decisión de fondo: ADR 0011.

Objetivo: enviar de una vez al alumnado su comentario, su nota o las dos cosas, ahora o a la hora que elija el docente.

## Recorrido

1. **Rellenar**, como ahora: rúbrica y nota en borrador con la extensión.
2. En **Publicar en Classroom**, fase **Listos para devolver** (`fase-4.md`), elegir entregas con la casilla de cada ficha. Entran las validadas cuya nota y rúbrica ya coinciden con Classroom, las que solo llevan comentario y las que solo tienen nota en borrador en Classroom (ADR 0013; sin marcar si hay validadas aquí).
3. **Repasar y confirmar**, en una ventana: cuántas entregas, y nombre, nota y comentario de cada una. Ahí se puede quitar a alguien y elegir **qué se envía**, Comentario y Nota, dos casillas marcadas de entrada (la nota lleva su rúbrica). Quien no recibe nada con lo elegido se dice aparte. Se avisa de que no se puede deshacer.
4. **Devolver** o, como opción secundaria, **Programar** con día y hora.
5. A su hora, la extensión abre una pestaña y va de una en una: comprueba, publica el comentario, devuelve si hay nota y anota.
6. SaerTa enseña el resultado: hechas, saltadas y por qué, y dudosas.

## Qué recibe cada uno

| Tiene | Se hace |
| --- | --- |
| Comentario y nota | Se publica el comentario y se devuelve |
| Solo nota | Se devuelve |
| Solo comentario (por ejemplo, no ha entregado) | Se publica el comentario; no se devuelve |
| Nada | No entra en la tanda |

- A quien aún no tiene la nota en borrador se le puede enviar solo el comentario, desde «Por poner en borrador».
- Si se elige enviar solo comentarios o solo notas, lo otro cuenta como no puesto en esta tanda y se puede enviar en otra.
- La confirmación agrupa a la gente así, para ver de un vistazo quién se queda sin nota o sin comentario.
- Si nadie tiene nada, no hay tanda.
- Con rúbrica se puede validar un comentario sin puntuar nada. Una rúbrica a medias, sin nota escrita, sigue sin poder validarse.

## Qué se puede parar

- **Antes de la hora:** cancelar, o programar otra vez, que sustituye. Volver a validar una entrega la saca de la tanda.
- **Durante:** un botón **Parar** en la pestaña. Termina la entrega en curso y no empieza otra.
- **Después:** nada. El comentario no se puede borrar y el aviso ya ha llegado.

## Comprobaciones antes de cada entrega

- Clase, tarea y alumno, por código y por nombre.
- Si se devuelve, la nota y la rúbrica en Classroom son las validadas.
- No está ya devuelta y no ha entregado nada después de la corrección.
- No se ha publicado ya ese comentario, tampoco en otra tanda.
- No hay nadie más seleccionado: el botón de devolver de Classroom actúa sobre las casillas marcadas.

Si falla una de estas, se salta esa entrega. Si no se reconoce la página o se ha cerrado la sesión, se para la tanda.

## Si algo se corta

| Qué pasa | Qué se hace |
| --- | --- |
| Chrome cerrado o ordenador suspendido a la hora | Queda pendiente. En cuanto se puede, se abre SaerTa y se pregunta: ahora, otra hora o cancelar |
| Más de 10 minutos de retraso | Igual: no sale sin preguntar |
| Se reinicia Chrome antes de la hora | La extensión pierde la tanda, la app no: en **Publicar en Classroom** se ofrece activarla otra vez |
| SaerTa no está en marcha a la hora | No sale nada: se abre su página, con la pregunta |
| Se corta tras publicar y antes de devolver | Queda como "comentario publicado, sin devolver". Al seguir, solo se devuelve |
| No se sabe si el comentario salió | Dudosa: no se reintenta y se enlaza para mirarla |

Antes de pulsar se anota "en marcha", y después, el resultado: así un corte nunca parece "sin empezar".

La app puede comprobar por la API la devolución y la nota, pero no el comentario: ese solo se ve en la página.

## Datos

- La tanda se guarda en la carpeta local, junto a las correcciones: código de entrega, hora, versión validada y estado. Sin nombres.
- La extensión recibe además el nombre y el comentario, y los guarda en memoria hasta terminar. En el ordenador deja solo la hora y la página de la tarea. Para no repetir, conserva en el ordenador solo qué entregas ha hecho, sin nombre ni texto.
- Permisos nuevos: `alarms`, para la hora, y preguntar a la app en este ordenador. Ninguna página más.
- **Una dirección sin sesión**, `/programado/<identificador>`: a la hora, la sesión de la app puede haber caducado. El identificador es aleatorio y solo contesta qué entregas siguen en pie, por código: ni nombres, ni notas, ni comentarios.

## Pasos

Cada uno se prueba en la clase de pruebas antes del siguiente:

1. **Mirar la página**: publicar un comentario y devolver una entrega a un alumno de prueba, con permiso del responsable.
2. **Una entrega, ahora**, con el docente delante.
3. **Varias, ahora**, con Parar y resultado.
4. **Con hora**, cancelación y avisos. En la pantalla queda en segundo plano, detrás de **Devolver**.

## Cómo es la página de Classroom

Vista el 2026-12-26 con la clase de pruebas, con un comentario publicado y dos entregas devueltas (autorizado por el responsable):

- En la lista de la izquierda, cada entrega tiene una casilla en una fila con `data-submission-id`. El botón de devolver actúa sobre las marcadas; con ninguna, está desactivado.
- Su etiqueta dice a cuántos: «Devolver trabajo a 0 alumnos seleccionados» o «Devolver trabajo a 1 alumno». Antes de pulsar tiene que decir 1 y la fila marcada ser la del alumno.
- **Quien no ha entregado también se puede devolver**: queda calificado, con «Sin entregar» junto a la nota.
- Al pulsar sale una ventana, «¿Devolver trabajo a 1 alumno?», con nombre y nota («Alumno: 7 puntos de 10»), un hueco para comentario y los botones «Cancelar» y «Enviar» (`data-mdc-dialog-action` `cancel` y `ok`). Es la última comprobación: tiene que haber un solo alumno, el suyo, con su nota.
- Al terminar (menos de 1 s) se cierra la ventana, sale «1 entrega devuelta» y la entrega pasa a «Calificado», sin «No devueltos».
- **Las filas cambian de sitio al devolver**: se busca siempre por identificador.
- El comentario tiene su propio botón, «Publicar», desactivado mientras no hay texto.
- Al publicar (menos de 1 s) se vacía el recuadro, el título pasa de «Ningún comentario privado» a «1 comentario privado», y el texto aparece en la lista. Así se sabe que ha salido, y también si ya estaba.

## Por confirmar en la página real

- Si funciona con la pestaña en segundo plano o la pantalla bloqueada: Chrome frena las pestañas que no se ven.

- Cómo queda un comentario de varias líneas.
- Si en una clase grande están en la página las filas de todo el alumnado.

## Cómo está hecho (pasos 2 y 3)

- Al confirmar, la app vuelve a leer Classroom y solo entrega la tanda si todo sigue como se repasó. Todo o nada.
- La extensión anota cada comentario como «en marcha» antes de pulsar, y lo recuerda aunque se cierre Chrome, hasta que la app lo guarda.
- Si al alumno le tocan las dos cosas, antes de publicar mira que también se vaya a poder devolver.
- Ante una duda o una página que no se reconoce, se para la tanda entera; si solo falla un alumno, se salta.
- Volver a validar con otro comentario permite enviarlo: el anterior no se puede quitar.

Con hora (paso 4):

- Una programación por tarea, como mucho a un mes.
- A la hora, la extensión pregunta a la app qué sigue en pie. Si no contesta, no sale nada.
- Como entonces no se puede leer la API, la página de Classroom es la que dice si ya está devuelto («Borrador») o si ha entregado quien no lo había hecho («Entregado»). **No se detecta** a quien ya había entregado y vuelve a entregar.
- Si hay otro envío en marcha, espera; pasados los 10 minutos, pregunta.

## Criterios de aceptación

- [x] Cada entrega recibe lo que tiene y nada más, con todas las combinaciones de la tabla.
- [x] Nada sale sin validar (en la app, o como nota en borrador en Classroom), sin incluir en una tanda o sin confirmar.
- [x] Un comentario no se publica nunca dos veces, tampoco tras un corte en cualquier punto.
- [x] Si falla el comentario, no se devuelve.
- [x] Una nota cambiada en Classroom, una entrega nueva u otro alumno seleccionado hacen que se salte.
- [x] Fuera de hora no sale nada sin preguntar.
- [x] Cancelar y Parar funcionan en cualquier momento antes de la entrega siguiente.
- [x] "No puedo ver lo de otro": clase ajena, 404, también al programar y cancelar.
- [x] En disco no queda ningún nombre de la lista de clase.
- [x] «Devolver ahora», probado con la clase de pruebas (responsable).
- [x] Programar, probado con la clase de pruebas (responsable).

## Decidido (responsable, 2026-12-26)

- Una sola confirmación para toda la tanda: cada entrega ya se validó aparte.
- Quien no ha entregado puede recibir un comentario sin nota.
- 10 minutos de margen en lo programado.
