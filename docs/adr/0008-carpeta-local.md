# ADR 0008 · Qué se guarda en el ordenador y dónde

- Estado: aceptado · 2026-12-24. Concreta el ADR 0002. La copia en Drive, en el ADR 0015. El nombre de la carpeta, en el ADR 0014.

## Decisión

Una carpeta fuera del proyecto: `SaerTa` en la carpeta personal del usuario, o la que diga `SAERTA_CARPETA_ENTREGAS`. Dentro:

- `entregas/T01/`: los trabajos de una tarea, con código. Es lo que se puede llevar a una IA.
- `_no-compartir/codigos.json`: a qué entrega corresponde cada código. Guarda **identificadores de Classroom, nunca nombres**: los nombres se leen de Classroom al mostrarlos.

La app no arranca si la carpeta está dentro del proyecto. No se usa Documentos por defecto porque Windows suele sincronizarla con OneDrive.

## Consecuencias

- Sin `codigos.json` no se puede saber de quién es cada trabajo descargado.
- No va cifrado por la app: depende del cifrado del disco y de la cuenta de Windows.
- Los ficheros se borran desde la app; los códigos se conservan para no cambiarlos en la corrección.
