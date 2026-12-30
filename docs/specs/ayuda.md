# Ayuda

Una página con cómo se usa la app y qué significa cada símbolo, para no tener que preguntarlo ni adivinarlo.

## Menú superior

- Con la sesión iniciada, la cabecera lleva **Mis clases** y **Ayuda**. Se marca dónde estás: «Mis clases» también dentro de una clase o de una tarea.
- En un móvil, el menú pasa a su propia línea.

## Página (`/ayuda`)

- Exige sesión, como el resto, pero no pide nada a Google: se puede leer sin conectar Classroom.
- Un índice arriba lleva a cada apartado:
  1. **Paso a paso:** elegir la tarea, descargar, validar y publicar.
  2. **Símbolos y colores**, por pantallas: colores, tareas, entregas, iconos, validar y publicar.
  3. **Cambiar de ordenador** (`copia-drive.md`) y **Sin internet**.
  4. **La extensión de Chrome:** para qué hace falta y qué pasa sin ella.
  5. **Privacidad:** qué se guarda, dónde, y qué llega a la IA.
- Las leyendas usan **los mismos componentes** que las pantallas, no copias: si cambia un símbolo, cambia aquí.
- Cada estado tiene su explicación. Si se añade uno al dominio y no se explica, no pasan los tipos (`apps/web/src/lib/legends.ts`).

## Criterios de aceptación

- [x] Se llega desde cualquier página con sesión; sin ella, lleva a Acceso.
- [x] Pasa axe, CSP y presupuesto de JS, y no se desborda en un móvil.
- [ ] Revisada por el responsable.
