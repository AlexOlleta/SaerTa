# Fase 1 · Clases y tareas

Estado: **hecha** y probada por el responsable con Google (2026-12-24).

Objetivo: el docente ve sus clases de Classroom, las tareas de cada una y las entregas de cada tarea. **Solo lectura.**

## Conectar con Classroom

- Permisos, todos de lectura: `classroom.courses.readonly`, `classroom.coursework.students.readonly` y `classroom.rosters.readonly`. Se piden al conectar, no al entrar. Sin permisos de Drive: solo se enseñan enlaces.
- La primera vez, una página explica qué se va a leer. Después se conecta sola (ADR 0006).
- La cuenta de Google debe ser la de la sesión. Si se deniega el permiso, el centro lo bloquea o algo falla, se explica y se puede reintentar.
- Al volver de Google se llega a la página que se quería ver, solo si es una de las de clases.

## Pantallas

1. **Mis clases** (`/clases`): clases activas en las que es docente, con sección. Es la portada.
2. **Clase** (`/clases/{clase}`): tareas publicadas, por fecha de entrega (la última primero; sin fecha, al final, y a igualdad la creada más tarde), con su fecha, puntos y cuántas entregas hay sin devolver. Un borde a la izquierda dice cómo está: **azul**, en plazo o sin fecha; **amarillo**, con el plazo pasado y entregas sin devolver; **verde** y una marca, con el plazo pasado y nada por devolver (quien no ha entregado no cuenta). Junto al título, iconos de Classroom y de la carpeta de la clase en Drive, si Classroom la da.
3. **Tarea** (`/clases/{clase}/tareas/{tarea}`):
   - fecha, puntos, enunciado plegado en **Instrucciones** y materiales en **Materiales** (cada uno, solo si hay), y junto al título los iconos de Classroom y de la carpeta de Drive (con aviso: muestra los nombres);
   - rúbrica, con criterios, niveles y puntos;
   - entregas por apellido: estado con su símbolo (**Asignada**, si aún hay plazo o no tiene fecha; **Sin entregar**; **Entregada**; **Devuelta**) y, debajo, si está **Anulada** o llegó con retraso (un reloj y cuánto; «Con retraso» solo se escribe si no se sabe cuánto); ficheros (en pantallas estrechas, solo su formato, numerado si se repite: «PDF 1», «PDF 2») o respuesta, nota (borrador o devuelta; vacía si no hay) y puntuación de la rúbrica. Si alguna lo tiene, también el comentario validado en la app y si está publicado (vacío si no hay); los escritos en Classroom no salen, porque su API no los da. Filtros: todas y uno por estado (Asignadas, solo si hay alguna); se aplican en la propia página, sin recargar ni moverla.
   - el tipo solo se dice si es una pregunta (corta o de opción múltiple);
   - **Iniciar correcciones** lleva al paso de la corrección donde se quedó (`fase-3.md`). Si hay notas en borrador sin devolver, al lado sale **Publicar borradores (n)**, que lleva directamente a **Publicar en Classroom** (ADR 0013).

## Seguridad

- Se comprueba en cada petición que la cuenta es **docente de esa clase**. No basta con que Google deje leerla: a una cuenta de administración le deja leer las ajenas. Una clase ajena o inexistente da el mismo 404.
- Respuestas de Google validadas con Zod. Los enlaces solo se pintan si son `http(s)`, y abren sin enviar la dirección de origen.
- Errores y registros sin nombres ni contenido.
- Si no se puede leer la rúbrica, se dice: no se da por hecho que no existe.

## Criterios de aceptación

- [x] Adaptador con MSW: paginado, límites, 401, 403, 404 y respuestas mal formadas.
- [x] El token no sale del servidor, caduca y se borra al salir; una sesión no usa el de otra.
- [x] "No puedo ver lo de otro": clase ajena, 404, también como administración o alumno de ella.
- [x] Denegar el permiso o volver con otra cuenta no conecta.
- [x] Las tres pantallas y la de conectar pasan axe, CSP y presupuesto de JS.
- [x] Guía del cliente OAuth actualizada.
- [x] Probado con una clase de pruebas real (responsable).
