// Corrección de una entrega (docs/specs/fase-3.md): lo que propone la IA y lo que valida el docente. Sin nombres.

export interface CriterionProposal {
  criterionId: string;
  /** `null`: la IA no ha sabido decidirlo o ha dicho un nivel que no existe. */
  levelId: string | null;
  reason: string;
}

export interface ProposalContent {
  criteria: CriterionProposal[];
  comment: string;
  /** Algo que la IA pide mirar: un fichero que falta, instrucciones dentro del trabajo… */
  warning: string;
}

export interface Proposal extends ProposalContent {
  at: Date;
}

export interface ChosenLevel {
  criterionId: string;
  /** `null`: el docente solo ha escrito los puntos. */
  levelId: string | null;
  points: number | null;
  /** Los puntos los escribió el docente: pueden no ser los del nivel. */
  manualPoints: boolean;
}

export interface Validation {
  at: Date;
  levels: ChosenLevel[];
  grade: number | null;
  /** La nota la escribió el docente: no es la suma de la rúbrica. */
  manualGrade: boolean;
  comment: string;
}

export interface Published {
  at: Date;
  /** `null`: era de una validación anterior, que ya no se guarda. */
  comment: string | null;
  /** `false`: se pulsó publicar y no se sabe si salió. */
  sure: boolean;
}

export interface Correction {
  submissionId: string;
  proposal: Proposal | null;
  validation: Validation | null;
  /** Cuándo dijo el docente que ya estaba en Classroom (docs/specs/fase-4.md). */
  passedAt: Date | null;
  /** El último comentario publicado por la extensión (docs/specs/fase-4c.md). */
  published: Published | null;
}

/** Un envío a una hora (docs/specs/fase-4c.md). Uno por tarea. */
export interface Schedule {
  /** Imposible de adivinar: con él pregunta la extensión, sin sesión, si sigue en pie. */
  id: string;
  at: Date;
  choice: 'both' | 'comment' | 'grade';
  /** `comment`: si lleva comentario. Lo guardado antes de apuntarlo, por si acaso, cuenta como que sí. */
  items: { submissionId: string; key: string; version: string; comment?: boolean | undefined }[];
}

export const emptyCorrection = (submissionId: string): Correction => ({
  submissionId,
  proposal: null,
  validation: null,
  passedAt: null,
  published: null,
});
