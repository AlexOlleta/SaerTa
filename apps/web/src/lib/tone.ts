// Un color significa siempre lo mismo (docs/specs/fase-3.md, "Etiquetas").

/** `todo`: sin empezar. `look`: le toca mirarlo al docente. `done`: hecho. `wrong`: algo no cuadra. */
export type Tone = 'todo' | 'look' | 'done' | 'wrong';

export const correctionTones = { pending: 'todo', proposed: 'look', validated: 'done' } as const satisfies Record<
  string,
  Tone
>;
export const matchTones = { missing: 'todo', same: 'done', different: 'wrong' } as const satisfies Record<string, Tone>;
export const commentTones = {
  ready: 'todo',
  doubt: 'look',
  sent: 'done',
  passed: 'done',
} as const satisfies Record<string, Tone>;
