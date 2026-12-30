# @saerta/domain

Lógica pura: login, sesión, entregas, códigos y quitanombres (ADR 0004), texto para la IA, lectura de su respuesta y nota con rúbrica (ADR 0003).

- `@saerta/domain/grade` se puede usar en el navegador; el resto arrastra Zod.
- Sin efectos: nada de red, disco ni `Date.now()` directo (recibe la hora como parámetro).
- Cobertura mínima 95 % y tests de mutación (Stryker).
