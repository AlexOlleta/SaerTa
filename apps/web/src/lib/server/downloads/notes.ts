// El docente confirma los avisos antes de pasar a Validar (docs/specs/fase-2.md).
import type { FileDownloadStore } from '@saerta/data';
import type { ClassroomClient } from '@saerta/integrations';
import { isDownloading } from './download';
import type { TaskRequest } from './page';

export type ReviewNoteResult = { ok: true } | { ok: false; reason: 'ocupada' | 'aviso' };

export async function reviewNotes(
  { classroom, store }: { classroom: ClassroomClient; store: FileDownloadStore },
  { accessToken, owner, courseId, workId }: TaskRequest,
  { code, notes, reviewed }: { code: string; notes: string[]; reviewed: boolean },
): Promise<ReviewNoteResult> {
  // Google confirma que sigue siendo docente de la clase.
  const course = await classroom.getCourse(accessToken, courseId);
  const key = { owner, courseId: course.id, workId };
  // La descarga guarda la tarea entera al acabar: lo marcado mientras tanto se perdería.
  if (isDownloading(key)) return { ok: false, reason: 'ocupada' };
  return (await store.reviewNotes(key, code, notes, reviewed)) ? { ok: true } : { ok: false, reason: 'aviso' };
}
