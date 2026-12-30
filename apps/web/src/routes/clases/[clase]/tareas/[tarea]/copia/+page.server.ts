import { fail } from '@sveltejs/kit';
import { formatDateTime } from '#lib/format.ts';
import { connectReason, copyPath } from '#lib/server/classroom/connect.ts';
import { loadCopyPage, restoreCopy, saveCopy } from '#lib/server/copies/copy.ts';
import { canCopyToDrive, readClassroom } from '#server/classroom.server.ts';
import { copyDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = async (event) => {
  const canCopy = await canCopyToDrive(event.locals);
  const page = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    loadCopyPage(copyDeps(classroom), { ...downloadTarget(event), accessToken }, canCopy),
  );
  return {
    ...page,
    copy: page.copy && { ...page.copy, at: formatDateTime(page.copy.at) },
    canCopy,
    reason: connectReason(event.url),
    connect: copyPath(event.url.pathname),
  };
};

async function run(event: RequestEvent, work: typeof saveCopy, done: 'saved' | 'brought') {
  if (!(await canCopyToDrive(event.locals))) return fail(403, { failure: 'permiso' as const });
  const replace = (await event.request.formData()).get('sustituir') === 'si';
  const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    work(copyDeps(classroom), { ...downloadTarget(event), accessToken }, replace),
  );
  return result.ok ? { done, works: result.works } : fail(409, { failure: result.reason });
}

export const actions: Actions = {
  guardar: (event) => run(event, saveCopy, 'saved'),
  traer: (event) => run(event, restoreCopy, 'brought'),
};
