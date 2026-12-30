# ADR 0014 · SaerTa también por dentro

- Estado: aceptado, a petición del responsable · 2026-12-30
- Completa el ADR 0012.

## Decisión

El nombre es el mismo donde se ve y donde no:

- **Paquetes:** `@saerta/*`, y los identificadores internos (el panel de la extensión, las carpetas temporales de los tests).
- **Carpeta de descargas:** `SaerTa` en la carpeta personal, y `SaerTa-demo` en modo demo (ADR 0008).

Las cookies llevan `teacher`, un nombre genérico.

## Consecuencias

- Si se cambia el nombre de la carpeta de descargas, la app no ve los trabajos ni las correcciones anteriores: hay que renombrarla a mano, con la app cerrada.
