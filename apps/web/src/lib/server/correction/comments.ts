// Los comentarios de una tarea que conoce la app. Los escritos en Classroom no: su API no los da.
import type { FileCorrectionStore, FileDownloadStore } from '@saerta/data';
import { type ShownComment, shownComment } from '@saerta/domain';
import { isDownloaded } from '#lib/server/downloads/page.ts';

interface Stores {
  store: FileDownloadStore;
  corrections: Pick<FileCorrectionStore, 'read'>;
}

/** `comments`, por entrega. Solo lo validado o ya publicado: lo que propone la IA no sale de la corrección. */
export async function savedInTask(
  { store, corrections }: Stores,
  target: { owner: string; courseId: string; workId: string },
): Promise<{ comments: Map<string, ShownComment>; started: boolean }> {
  const task = await store.find(target);
  if (!task) return { comments: new Map(), started: false };
  const saved = await corrections.read(task);
  const comments = new Map(
    [...saved.values()].flatMap((correction) => {
      const comment = shownComment(correction);
      return comment ? [[correction.submissionId, comment] as const] : [];
    }),
  );
  const corrected = [...saved.values()].some((c) => c.proposal || c.validation);
  return { comments, started: corrected || (await isDownloaded(store, target)) };
}
