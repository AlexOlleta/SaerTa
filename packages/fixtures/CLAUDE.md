# @saerta/fixtures

Datos **inventados** para tests y modo demo. Única fuente de datos de ejemplo del proyecto.

- `generateTeachers({ seed, domain })` da los docentes del modo demo.
- Reproducibles: todo sale de `createRandom(seed)`. Nada de `Math.random()` ni de la fecha actual.
- Nunca datos reales. Correos solo con dominios `example.com` o `.test`.
