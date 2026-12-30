# Fase 2 · Descarga sin nombres

Estado: **hecha y probada con Google** (2026-12-24). El visor, solo con datos inventados.

Objetivo: tener en el ordenador los trabajos de una tarea con código en vez de nombre, listos para corregir. Nada se escribe en Classroom ni en Drive.

## Pantalla (`/clases/{clase}/tareas/{tarea}/descarga`)

- La primera vez explica el permiso de Drive y lo pide (ADR 0007). Denegarlo no desconecta Classroom.
- **Descargar** baja las entregadas sin devolver; una casilla añade las devueltas. Repetirlo actualiza los ficheros y conserva los códigos.
- Dice en qué carpeta están y enseña una tabla: código, alumnado, adjuntos y avisos.
- Cada aviso lleva una casilla: el docente la marca cuando lo ha revisado y queda tachado. **No se pasa a Validar** hasta marcar los de todos los trabajos sin validar.
- Al volver a descargar, lo marcado se conserva solo si el trabajo y sus avisos son los mismos.
- **Borrar los adjuntos** los quita del ordenador.

## Visor (`/clases/{clase}/tareas/{tarea}/descarga/{código}`)

- Enseña lo guardado en el ordenador, que es lo que leerá la IA: el `.md` con formato, el texto tal cual, las fotos en la página y los PDF escaneados en otra pestaña.
- Lleva los avisos de la entrega y pasa a la anterior y a la siguiente, en el orden de los códigos: por todos los trabajos o solo por los que tienen aviso.
- **Marcar como revisado y seguir** confirma sus avisos y pasa al siguiente; en el último, vuelve a Descargar.
- El nombre y los originales (Classroom y Drive) están plegados: se puede corregir sin saber de quién es.
- El texto del alumnado nunca se inserta como HTML; solo se enlazan direcciones `http` y `https`.
- De un texto muy largo se enseñan los primeros 200 000 caracteres y se dice.

## Códigos (ADR 0004)

- `T01` es el número de la tarea; `A07`, un número al azar que no sigue la lista. Varios ficheros: `T01-A07-1`, `T01-A07-2`.
- Una entrega nueva recibe un número libre, también al azar.

## Formatos

| Entrega | Qué se guarda |
| --- | --- |
| Documento de Google | Texto con formato (`.md`) y sus imágenes aparte, con aviso |
| Presentación de Google o PowerPoint (`.pptx`) | Texto (`.txt`) de las diapositivas y sus imágenes aparte, con aviso |
| Word (`.docx`) | Texto (`.txt`), sin encabezados, y sus imágenes aparte, con aviso |
| PDF con texto | Texto (`.txt`) y sus imágenes aparte, detrás del texto de su página, con aviso |
| PDF escaneado | El PDF tal cual, con aviso |
| JPG, PNG, WebP | La imagen sin metadatos (ubicación, cámara), con aviso |
| Texto, CSV, respuesta corta | Texto |
| Lo demás (vídeo, audio, HEIC, hojas de cálculo, enlaces, Forms, más de 25 MB) | No se descarga y se dice |

En el texto, cada imagen deja su marca en su sitio: `[imagen T01-A07-2.png]`. Así se ve en el visor y al corregir, y la IA sabe a qué fichero corresponde. Se guardan sin metadatos, hasta 30 por documento. Si alguna no se puede traer (GIF, dibujos antiguos), o hay tablas, fórmulas o formas en un Word o una presentación, se avisa. De un PDF no se traen las imágenes de menos de 32 píxeles (viñetas, iconos) y siempre se avisa: tablas, fórmulas y dibujos se pierden. De las presentaciones no se leen las notas del orador; si una de Google pasa de 10 MB, Google no la da entera y se guarda solo el texto, con aviso.

La ruta de la carpeta sale con un botón para copiarla. No se abre desde la app: solo valdría en local, no en un servidor, un Chromebook o un móvil.

## Nombres dentro del texto

- Nombre con apellido, en cualquier orden, con o sin tildes y mayúsculas: se cambia por el código, sea del autor o de otra persona de la clase.
- Dos apellidos o dos nombres seguidos: igual, salvo que formen parte de otro nombre ("Federico García Lorca").
- Un solo nombre o apellido: solo el del autor, con mayúscula y si no forma parte de otro nombre ("Pablo Neruda"). El resto no se toca, para no estropear el texto, y se **avisa**.
- Correos: `[correo]`.
- Es una ayuda, no una garantía: motes, erratas y nombres de fuera de la clase no se detectan. La pantalla lo dice.

## Seguridad

- Solo ficheros de entregas de una clase propia; clase ajena, 404.
- El nombre original del fichero no se usa, no se guarda y no se registra.
- Word y PDF son entradas externas: con límite de tamaño, también al descomprimir.
- Un fichero que falla no para la descarga: se avisa en su fila.

## Criterios de aceptación

- [x] Los nombres de la lista no aparecen en los ficheros de texto ni en los nombres de fichero de la demo.
- [x] Códigos al azar, sin repetir y estables al volver a descargar.
- [x] Con un aviso sin marcar no se entra en Validar ni se prepara el texto para la IA, tampoco escribiendo la dirección.
- [x] La app no arranca con la carpeta dentro del proyecto.
- [x] "No puedo ver lo de otro": clase ajena, 404, también al descargar, al borrar y al marcar un aviso.
- [x] Denegar Drive lo explica y deja seguir viendo las clases.
- [x] Imágenes sin ubicación ni datos de la cámara.
- [x] La pantalla pasa axe, CSP y presupuesto de JS.
- [x] El visor da 404 con una clase ajena, un código inexistente o un fichero que no es de esa entrega.
- [x] HTML, scripts y enlaces `javascript:` dentro de un trabajo no se ejecutan.
- [x] Descarga probada con una clase de pruebas real (responsable).
- [ ] Visor probado con una clase de pruebas real (responsable).
