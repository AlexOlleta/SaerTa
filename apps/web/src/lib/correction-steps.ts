import type { CorrectionStepId } from '@saerta/domain';

/** La página de cada paso, dentro de la tarea. */
export const STEP_PATHS: Readonly<Record<CorrectionStepId, string>> = {
  download: 'descarga',
  validate: 'correccion',
  publish: 'devolucion',
};

export const downloadPath = ({ clase, tarea }: { clase: string; tarea: string }) =>
  `/clases/${clase}/tareas/${tarea}/${STEP_PATHS.download}`;
