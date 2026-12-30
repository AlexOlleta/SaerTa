# @saerta/files

Convierte los ficheros de las entregas a texto, o a imágenes sin metadatos (`docs/specs/fase-2.md`).

- Todo lo que entra es externo: límites de tamaño, también al descomprimir, y ningún fallo sale como excepción de `convertFile`.
- `readMarkdown` da bloques para pintar, nunca HTML.
- No quita nombres: de eso se encarga `createNameRemover` (domain).
- Ficheros de prueba solo los inventados de `@saerta/fixtures`. Cobertura mínima 85 %.
