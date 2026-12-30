# Extensión de Chrome

Lleva a Classroom lo que has validado, en dos pasos: primero **rellena** la rúbrica y la nota en borrador; después, cuando tú lo confirmas, **envía** al alumnado el comentario y la nota.

SaerTa busca la extensión al abrir el paso **Publicar**. Si no la encuentra, avisa allí.

## Instalar

1. En la carpeta del proyecto: `pnpm run extension`.
2. En Chrome, abre `chrome://extensions` y activa **Modo de desarrollador** (arriba a la derecha).
3. **Cargar descomprimida** → carpeta `apps/extension/dist`.
4. Recarga SaerTa si lo tenías abierto.

Si el centro bloquea las extensiones, TIC tiene que permitirla en la consola de administración.

Tras cambiar el código: repite el paso 1, pulsa recargar en la tarjeta de la extensión y recarga las páginas abiertas.

## Rellenar

1. En la tarea: **Iniciar correcciones** (o **Continuar correcciones**) → paso **Publicar** → **Rellenar en Classroom**.
2. Se abre la primera entrega. Abajo a la izquierda sale un panel con lo que se va a poner: pulsa **Rellenar en borrador**.
   Siempre se abre una pestaña nueva; las de Classroom que ya tuvieras abiertas no se tocan.
3. Si ya hay otros puntos, lo dice antes de sustituirlos.
4. Sigue con **Siguiente**. Puedes saltarte alguno: cuando has pasado por todos, sale también **Volver a SaerTa**, con cuántos quedan sin rellenar. Con la **X** se cierra el panel; vuelve a salir en la entrega siguiente o al recargar.
5. Cuando pone «No quedan más», **Volver a SaerTa** te lleva al paso **Publicar** y cierra el panel. La pestaña de Classroom se queda abierta, por si quieres repasar o cambiar algo allí. Al terminar, en SaerTa tiene que poner «Coincide con Classroom».

## Devolver en Classroom

1. En el paso **Publicar** → **Devolver en Classroom**, elige qué se envía (comentario, nota o las dos cosas) y a quién. El tic y la X dicen qué hay de cada uno: comentario escrito, y nota y rúbrica ya en Classroom. El apartado sale cuando hay algo que devolver: antes, rellena las notas en borrador.
2. Pulsa **Devolver**, repásalo en la ventana y confirma con **Devolver**. No se puede deshacer.
3. Se abre una pestaña de Classroom que va de una en una. No la toques; puedes pulsar **Parar después de este**.
4. En SaerTa sale el resultado, y a quién se ha saltado y por qué.

### A otra hora

En la ventana de confirmación, **Programar para otra hora**. A esa hora tienen que estar en marcha el ordenador (sin suspender), Chrome con tu sesión de Classroom y SaerTa. No hace falta que sigas dentro de SaerTa.

Si algo falta, o se pasan 10 minutos, no sale nada y se te pregunta. Si cierras Chrome antes, entra en el paso **Publicar** y pulsa **Activar otra vez**.

### Si hay dudas

Si no se sabe si un comentario salió, el envío se para y te pide que lo mires en Classroom. Hasta que contestes, no lo repite.

La app tiene que estar en `http://localhost:5174` y Chrome, con la misma cuenta en Classroom.
