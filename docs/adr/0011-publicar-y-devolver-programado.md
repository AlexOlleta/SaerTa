# ADR 0011 · Publicar el comentario y devolver, ahora o a una hora

- Estado: aceptado · 2026-12-26
- Cambia dos puntos anteriores: "la extensión nunca pulsa Devolver" (ADR 0005) y "el comentario no va a la extensión" (ADR 0010).

## Contexto

- Un comentario programado sin la devolución queda a medias: el alumno recibe el comentario, pero no la nota.
- Classroom no documenta ninguna forma de programar una devolución: es [siempre manual](https://support.google.com/edu/classroom/answer/6020294).
- La API solo deja [devolver entregas de tareas creadas por la propia app](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork.studentSubmissions/return) y no ofrece comentarios privados. Queda la extensión.
- El alumno se entera al momento, y un comentario privado [no se puede editar ni borrar](https://support.google.com/edu/classroom/answer/9093530).

## Decisión

- La extensión puede publicar el comentario y devolver, **solo** en entregas que el docente ha validado una a una y ha incluido en una tanda. Cada una recibe lo que tenga puesto: comentario, nota o las dos cosas.
- La tanda se envía **ahora** o a una hora. Lo principal es **ahora**; la hora es secundaria, porque exige tener todo arrancado.
- Si van las dos cosas, **primero el comentario y justo después la devolución**. Si el comentario falla, no se devuelve.
- Antes de actuar se comprueba todo otra vez. Lo que no coincida se salta y se avisa.
- **Ante la duda, no se repite.** Si no se sabe si un comentario salió, lo mira el docente.
- Si llega la hora y no se ha podido hacer, no sale tarde por su cuenta: queda pendiente y se pregunta.
- La tanda se guarda en la app, sin nombres (ADR 0009). La extensión la tiene solo en memoria.
- A la hora, la extensión pregunta a la app qué sigue en pie, en una dirección sin sesión con un identificador aleatorio y sin datos de nadie.

## Alternativas descartadas

- **Solo comentarios, sin devolver nunca:** quien tiene nota recibe la mitad.
- **Un servidor en la nube** que actúe con el ordenador apagado: tendría que entrar en Classroom con la cuenta del docente (contra el ADR 0002).
- **Crear las tareas desde SaerTa:** la API permitiría nota y devolución, pero no comentarios ni las tareas que ya existen. Se puede valorar en la fase 5.

## Consecuencias

- Con hora, hacen falta entonces el ordenador encendido y sin suspender, Chrome abierto y la sesión de Classroom iniciada.
- Es la parte más delicada del proyecto: un error lo ve el alumnado. Se construye por pasos y con alumnado de prueba.
- Si Google cambia la página, la tanda se para entera.
- Antes de repartirla a más docentes hay que revisar las condiciones de uso de Google.
