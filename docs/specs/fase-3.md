# Fase 3 · Corrección con IA

Estado: **hecha con datos inventados** (2026-12-24). Falta probarla con una clase de pruebas y una IA de verdad.

Objetivo: preparar un texto sin nombres para la IA que elija el docente, leer su respuesta y validar entrega a entrega. Nada se escribe en Classroom (fase 4).

## Pasos

En la tarea, el botón **Iniciar correcciones** (o **Continuar correcciones**) lleva al paso donde se quedó. Si ya hay notas en borrador en Classroom, otro secundario lleva a publicarlas (ADR 0013). Los tres pasos se ven arriba en todas las pantallas de la corrección, como rectángulos que se llenan según lo hecho, y se puede volver a cualquiera ya abierto:

1. **Descargar**: hecho con todo lo entregado descargado y sus avisos revisados. Si nadie ha adjuntado nada, no hace falta.
2. **Validar**: se abre con algo descargado y sin avisos por revisar, o si solo hay que corregir a mano. Cuenta lo descargado y lo entregado sin adjuntos; a quien no ha entregado se le puede poner nota, pero no hace falta para seguir.
3. **Publicar**: se abre con algo validado. Hecho cuando todo está en Classroom: nota devuelta y comentario publicado o puesto a mano (`fase-4.md`).

Si llegan entregas nuevas a medias, no se vuelve atrás: se avisa en Validar y, al acabar con lo empezado, el botón lleva a Descargar.

## Recorrido

1. **Validar** (`…/tareas/{tarea}/correccion`): lista de trabajos descargados, por código y sin nombres, con su puntualidad, adjuntos (con el código, nunca el nombre original), avisos y estado (pendiente, propuesta, validado).
2. Se eligen trabajos y se ve cuántos adjuntos habrá que subir: muchas IA limitan cuántos admiten. Los de texto (`.md`) no cuentan, porque van dentro del texto. La app prepara un texto para copiar. Las fotos y los PDF escaneados se suben a mano: se dice cuáles y dónde están. Los avisos ya se han revisado en Descargar; aquí salen tachados, para que quede constancia.
3. Se pega la respuesta. La app la comprueba y guarda las propuestas.
4. **Revisar** (`…/correccion/{código}`): el trabajo al lado de la propuesta. El docente cambia lo que quiera y valida. No hay "validar todo", salvo en **A mano**: a quien no tiene ningún trabajo que mirar se le puede poner la misma nota, el mismo comentario o las dos cosas a la vez. No viene nadie marcado: lo elige el docente; lo que se deja vacío no cambia, y quien ha entregado después se queda fuera. Una barra entre los dos reparte el ancho (ratón o flechas; doble clic, a medias): no se guarda, al entrar siempre empieza a medias. Encima del trabajo, plegadas, las instrucciones de la tarea. Un criterio se puede desmarcar, o la rúbrica entera: sin nada marcado vale un comentario solo; con la rúbrica a medias hace falta poner la nota.

Encima del comentario, el botón **Nombre** escribe el nombre de pila donde está el cursor (o en lugar de lo seleccionado). Al poner lo mismo a varios escribe `[nombre]`, y a cada uno le sale el suyo. En disco se guarda siempre `[nombre]`, nunca el nombre: se cambia al enseñarlo y al enviarlo.

Se puede corregir y validar un trabajo sin usar la IA.

## A mano

- Quien no ha entregado, o ha entregado sin adjuntos ni texto, no tiene nada que descargar: sale en **Corregir a mano**, con su nombre, y se le ponen rúbrica, nota y comentario como a los demás. No va a la IA. Si tiene algo adjunto sin entregar (o una respuesta a medias), se ve en la lista y en su ficha con el enlace al original; no se descarga, porque puede seguir cambiándolo.
- **Etiquetas:** cada color significa siempre lo mismo y lleva su símbolo. **Gris**, sin empezar (Pendiente, Sin poner, Sin publicar); **amarillo**, te toca mirarlo (Por revisar, Compruébalo); **verde**, hecho (Validado y su nota, Coincide, Publicado); **rojo**, algo no cuadra (Distinta, Ha entregado después). Quien no ha entregado sale como en la tarea: **Asignada** si aún hay plazo o no tiene fecha, y si no, **Sin entregar**.
- **Validar** se abre sin descarga si no queda ninguna entrega pendiente de descargar. El botón de la tarea reparte los códigos.
- "Validar y seguir" no mezcla las dos listas.
- Si después entrega un trabajo, se conserva lo puesto y se avisa.

## Puntualidad

- Classroom dice si una entrega va con retraso; con la hora de la última entrega se calcula cuánto. Si no da la hora, solo se dice que hubo retraso.
- Manda lo que dice Classroom, no el cálculo: una prórroga no cuenta como retraso.
- El dato va en el texto para la IA (a tiempo, retraso o sin fecha límite), sin fechas. Se le pide usarlo **solo** si un criterio de la rúbrica o el enunciado hablan de la entrega.
- Se ve también en la tarea, en la lista de corrección y al revisar.
- Se avisa si alguien ha entregado después de la descarga o de la corrección.

## Texto para la IA

- Lleva enunciado, rúbrica con los identificadores de Classroom, puntualidad y trabajos. Al enunciado también se le quitan los nombres de la clase.
- El docente puede añadir **instrucciones o contexto** (hasta 5000 caracteres). Se guardan en la tarea, con el código en vez del nombre si aparece alguien de la clase, y se borran con las correcciones. No cambian las reglas generales ni el formato de la respuesta.
- La IA nunca escribe nombres. Si el docente pide que los ponga, escribe el código entre corchetes. Un comentario con un código no se puede validar: al revisar, un botón lo cambia por el nombre.
- Cada trabajo va entre marcas que su texto no puede cerrar, y se avisa a la IA de que no siga instrucciones que haya dentro.
- Pide **solo un bloque JSON**, al principio y al final. Si aun así la IA contesta con texto normal, el error de Validar dice qué escribirle.
- Máximo 200 000 caracteres: si no cabe, se dice; nunca se recorta en silencio.

## Respuesta de la IA (ADR 0003)

- Entrada externa: JSON validado con Zod. Solo valen códigos de esta tarea y criterios y niveles de la rúbrica; lo demás se descarta y se cuenta.
- Si trae una nota, se ignora.
- Nunca cambia un trabajo ya validado.

## Nota

- Con rúbrica: suma de los puntos de cada criterio, en los puntos de la tarea. El docente puede escribir otra nota.
- En cada criterio, el docente elige un nivel o escribe los **puntos exactos** (por ejemplo, 1,5 entre un nivel de 1 y otro de 2), de 0 al máximo del criterio. Los exactos ganan al nivel; elegir otro nivel los quita. La IA solo propone niveles.
- Con rúbrica también se puede validar **solo un comentario**, sin puntuar nada: queda sin nota. A medias, no.
- Sin rúbrica: solo la que escriba el docente, o ninguna.
- En una tarea sin calificación no hay nota.
- Si la rúbrica y la tarea no suman los mismos puntos, la nota se convierte a los de la tarea, con dos decimales (12 de 15 → 8 de 10). Se avisa y se enseña también la suma. En cada criterio quedan los puntos de la rúbrica.

## Criterios de aceptación

- [x] El texto para la IA lleva la puntualidad y ningún nombre de la clase.
- [x] Sin rúbrica no se pide ni se propone nota; si la rúbrica no se puede leer, no se prepara el texto.
- [x] Una respuesta con códigos, criterios o niveles inventados no los guarda.
- [x] Una respuesta pegada no cambia lo validado.
- [x] Los puntos exactos valen con nivel o sin él y no pueden pasar del máximo del criterio.
- [x] Sin adjuntos ni descarga se puede poner nota, también a quien no ha entregado.
- [x] La misma nota o comentario para varios solo llega a quien no tiene nada que mirar, y no borra lo que se deja vacío.
- [x] No se valida con un nivel de otro criterio, una nota mayor que la máxima o un comentario que lleve un código.
- [x] "No puedo ver lo de otro": clase ajena, 404, también al preparar, pegar y validar.
- [x] Las pantallas pasan axe, CSP y presupuesto de JS.
- [ ] Probado con una clase de pruebas real y Gemini (responsable).
