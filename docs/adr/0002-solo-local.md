# ADR 0002 · Funciona en el ordenador del docente

- Estado: aceptado · 2026-12-24

## Decisión

Por ahora la app se ejecuta en local, sin facturación ni servidores propios. Las entregas se guardan solo en el ordenador del docente, en una carpeta **fuera del proyecto** que elige en la configuración; si quiere, con una copia en su Drive (ADR 0015). Los tokens de Google nunca se guardan en disco (ADR 0006). Las sesiones viven en memoria.

## Consecuencias

- Al reiniciar la app hay que volver a entrar.
- Lo que deba conservarse (relación código-alumno, correcciones, comentarios programados) necesitará un almacén local. Los códigos, en el ADR 0008.
- Antes de usar alumnado real: consultar al DPD y completar la EIPD. La primera prueba se hace con una clase y cuentas de prueba, sin alumnado.
