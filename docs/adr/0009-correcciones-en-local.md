# ADR 0009 · Correcciones en la carpeta privada

- Estado: aceptado · 2026-12-24. Amplía el ADR 0008. La copia en Drive, en el ADR 0015.

## Decisión

- Las propuestas y lo validado se guardan en `_no-compartir/correcciones/T01.json`, un fichero por tarea.
- Llevan identificadores de Classroom, niveles, nota y comentario; **nunca nombres**. Si el comentario lleva el nombre de pila del alumno, se guarda `[nombre]` en su lugar (2026-12-30).
- La propuesta de la IA y la validación del docente son datos distintos: validar no borra la propuesta.
- También se guarda cuándo marcó el docente cada trabajo como pasado a Classroom (fase 4).
- El texto para la IA y su respuesta literal no se guardan.
- Borrar los trabajos descargados no borra las correcciones; se borran aparte, en la pantalla de corrección.

## Consecuencias

- Una nota y un comentario son datos personales aunque no lleven nombre: valen las mismas precauciones que para los códigos.
- La fase 4 solo puede usar lo validado.
- Un fichero dañado da un error y no se rehace: no se pierde trabajo del docente en silencio.
