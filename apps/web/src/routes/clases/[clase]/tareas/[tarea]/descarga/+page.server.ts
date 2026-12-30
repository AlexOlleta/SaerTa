import { fail } from '@sveltejs/kit';
import { connectReason, drivePath } from '#lib/server/classroom/connect.ts';
import { loadDownloadStep } from '#lib/server/correction/progress.ts';
import { downloadTask, removeDownload } from '#lib/server/downloads/download.ts';
import { reviewNotes } from '#lib/server/downloads/notes.ts';
import { canReadDrive, readClassroom } from '#server/classroom.server.ts';
import { correctionDeps, downloadDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const page = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    loadDownloadStep(correctionDeps(classroom), { ...downloadTarget(event), accessToken }),
  );
  return {
    ...page,
    canDownload: await canReadDrive(event.locals),
    reason: connectReason(event.url),
    connect: drivePath(event.url.pathname),
  };
};

export const actions: Actions = {
  descargar: async (event) => {
    if (!(await canReadDrive(event.locals))) return fail(403, { failure: 'permiso' as const });
    const includeReturned = (await event.request.formData()).get('devueltas') === 'si';
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      downloadTask(downloadDeps(classroom), { ...downloadTarget(event), accessToken, includeReturned }),
    );
    if (!result.ok) return fail(result.reason === 'ocupada' ? 409 : 500, { failure: result.reason });
    return { done: result.submissions };
  },
  revisar: async (event) => {
    const data = await event.request.formData();
    const input = {
      code: String(data.get('trabajo') ?? ''),
      notes: data.getAll('aviso').map(String),
      reviewed: data.get('revisado') === 'si',
    };
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      reviewNotes(downloadDeps(classroom), { ...downloadTarget(event), accessToken }, input),
    );
    if (!result.ok) return fail(result.reason === 'ocupada' ? 409 : 400, { failure: result.reason });
    return { reviewed: true };
  },
  borrar: async (event) => {
    await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      removeDownload(downloadDeps(classroom), { ...downloadTarget(event), accessToken }),
    );
    return { removed: true };
  },
};
