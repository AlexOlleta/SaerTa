import { error } from '@sveltejs/kit';
import { readWorkFile } from '#lib/server/downloads/view.ts';
import { readClassroom } from '#server/classroom.server.ts';
import { downloadDeps, downloadTarget } from '#server/downloads.server.ts';
import type { RequestHandler } from './$types';

/** Las fotos y los PDF escaneados del visor. Solo tipos fijos y sin guardarse en la caché. */
export const GET: RequestHandler = async (event) => {
  const { codigo, fichero } = event.params;
  const file = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    readWorkFile(downloadDeps(classroom), { ...downloadTarget(event), accessToken }, codigo, fichero),
  );
  if (!file) error(404);
  return new Response(file.bytes, {
    headers: { 'content-type': file.type, 'content-disposition': 'inline', 'cache-control': 'private, no-store' },
  });
};
