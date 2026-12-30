import type { FileDownloadStore } from '@saerta/data';
import type { TaskKey } from '@saerta/domain';

/** Confirma todos los avisos de una tarea, como haría el docente en Descargar. */
export async function reviewAllNotes(store: FileDownloadStore, { owner, courseId, workId }: TaskKey): Promise<void> {
  const task = await store.find({ owner, courseId, workId });
  if (!task) throw new Error('tarea sin descargar');
  await store.save({ ...task, submissions: task.submissions.map((s) => ({ ...s, reviewed: s.notes })) });
}
