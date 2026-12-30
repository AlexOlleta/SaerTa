import { error, fail, redirect } from '@sveltejs/kit';
import { downloadPath } from '#lib/correction-steps.ts';
import { reviewNotes } from '#lib/server/downloads/notes.ts';
import { loadWorkView } from '#lib/server/downloads/view.ts';
import { readClassroom } from '#server/classroom.server.ts';
import { downloadDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad } from './$types';

const CODE = /^T\d{2,}-A\d{2,}$/;
/** `?ver=avisos`: pasar solo por los trabajos con algún aviso. */
const onlyNotes = (url: URL) => url.searchParams.get('ver') === 'avisos';

export const load: PageServerLoad = async (event) => {
  const { codigo } = event.params;
  const view = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    loadWorkView(downloadDeps(classroom), { ...downloadTarget(event), accessToken }, codigo, onlyNotes(event.url)),
  );
  if (!view) error(404);
  return view;
};

export const actions: Actions = {
  /** Da por revisados los avisos que se han visto y sigue, o vuelve a Descargar si era el último. */
  revisar: async (event) => {
    const data = await event.request.formData();
    const input = { code: event.params.codigo, notes: data.getAll('aviso').map(String), reviewed: true };
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      reviewNotes(downloadDeps(classroom), { ...downloadTarget(event), accessToken }, input),
    );
    if (!result.ok) return fail(result.reason === 'ocupada' ? 409 : 400, { failure: result.reason });
    const next = String(data.get('siguiente') ?? '');
    const filter = data.get('ver') === 'avisos' ? '?ver=avisos' : '';
    const list = downloadPath(event.params);
    redirect(303, CODE.test(next) ? `${list}/${next}${filter}` : list);
  },
};
