// La corrección de una tarea es un solo recorrido: descargar, validar y publicar (docs/specs/fase-3.md).

export type CorrectionStepId = 'download' | 'validate' | 'publish';

export interface CorrectionStep {
  id: CorrectionStepId;
  done: number;
  total: number;
  /** Si ya se puede entrar. */
  open: boolean;
}

export interface CorrectionProgress {
  steps: CorrectionStep[];
  /** El paso donde se ha quedado. */
  current: CorrectionStepId;
  /** Trabajos con avisos sin confirmar: hasta entonces no se pasa a validar. */
  toReview: number;
}

export interface CorrectionCounts {
  /** Hay entregas con algo que descargar, también las devueltas. */
  withWork: boolean;
  /** Hay entregas sin nada que descargar: se corrigen a mano. */
  withoutWork: boolean;
  toDownload: number;
  downloaded: number;
  /** De los descargados y sin validar, los que tienen algún aviso sin confirmar. */
  toReview: number;
  toValidate: number;
  validated: number;
  /** De los validados, los que ya están en Classroom. */
  passed: number;
}

export function correctionProgress(counts: CorrectionCounts): CorrectionProgress {
  const { withWork, withoutWork, toDownload, downloaded, toReview, toValidate, validated, passed } = counts;
  const canValidate = toReview === 0 && (downloaded > 0 || validated > 0 || (toDownload === 0 && withoutWork));
  const total = toValidate + validated;
  return {
    steps: [
      { id: 'download', done: downloaded - toReview, total: downloaded + toDownload, open: withWork },
      { id: 'validate', done: validated, total, open: canValidate },
      { id: 'publish', done: passed, total, open: validated > 0 },
    ],
    current: currentStep(),
    toReview,
  };

  function currentStep(): CorrectionStepId {
    if (!canValidate) return 'download';
    if (total === 0 || toValidate > 0) return 'validate';
    // Lo que haya llegado después no interrumpe: se descarga cuando se acaba con lo empezado.
    return passed === validated && toDownload > 0 ? 'download' : 'publish';
  }
}
