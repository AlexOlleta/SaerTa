// Lo que se sabe de los trabajos descargados de una tarea (docs/specs/fase-2.md). Sin nombres.

export const DOWNLOAD_NOTES = [
  /** Foto: puede verse el nombre. */
  'image',
  /** PDF sin texto: puede verse el nombre o estar en sus propiedades. */
  'scan',
  /** Se guardó el texto, pero puede haber imágenes, tablas o fórmulas. */
  'textOnly',
  /** Queda alguna palabra que coincide con un nombre de la clase. */
  'names',
  /** Ya no está en la clase: no se sabe qué nombre quitar. */
  'unknownAuthor',
  'unsupported',
  'tooBig',
  'unreadable',
  /** Enlace, vídeo o formulario. */
  'notFile',
  'empty',
] as const;
export type DownloadNote = (typeof DOWNLOAD_NOTES)[number];

export interface DownloadedSubmission {
  submissionId: string;
  code: number;
  files: string[];
  notes: DownloadNote[];
  /** Los avisos que el docente ya ha revisado. */
  reviewed: DownloadNote[];
}

export interface TaskKey {
  /** Cuenta de Google del docente. */
  owner: string;
  courseId: string;
  workId: string;
}

export interface TaskDownload extends TaskKey {
  number: number;
  downloadedAt: Date | null;
  submissions: DownloadedSubmission[];
  /** La última copia de Drive guardada o traída por este ordenador (ADR 0015). */
  copy?: string | undefined;
}
