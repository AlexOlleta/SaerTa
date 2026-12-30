import { fail, redirect } from '@sveltejs/kit';
import { downloadPath } from '#lib/correction-steps.ts';
import { MAX_GUIDANCE, preparePrompt, saveReply } from '#lib/server/correction/assistant.ts';
import { clearCorrections, loadCorrectionPage } from '#lib/server/correction/task.ts';
import { validateTogether } from '#lib/server/correction/together.ts';
import { readClassroom } from '#server/classroom.server.ts';
import { correctionDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad } from './$types';

const CODE = /^T\d{2,}-A\d{2,}$/;

export const load: PageServerLoad = async (event) => {
  const page = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    loadCorrectionPage(correctionDeps(classroom), { ...downloadTarget(event), accessToken }),
  );
  // Con avisos sin confirmar, primero Descargar.
  if (page.progress.toReview > 0) redirect(303, downloadPath(event.params));
  const validated = event.url.searchParams.get('validado') ?? '';
  return { ...page, maxGuidance: MAX_GUIDANCE, justValidated: CODE.test(validated) ? validated : null };
};

export const actions: Actions = {
  preparar: async (event) => {
    const data = await event.request.formData();
    const codes = data.getAll('trabajo').map(String);
    const guidance = String(data.get('indicaciones') ?? '');
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      preparePrompt(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, codes, guidance),
    );
    if (!result.ok) return fail(400, { step: 'prepare' as const, failure: result.reason });
    return { prepared: result };
  },
  leer: async (event) => {
    const raw = String((await event.request.formData()).get('respuesta') ?? '');
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      saveReply(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, raw),
    );
    if (!result.ok) return fail(400, { step: 'read' as const, failure: result.reason });
    return { reply: result };
  },
  juntos: async (event) => {
    const data = await event.request.formData();
    const input = {
      codes: data.getAll('trabajo').map(String),
      grade: String(data.get('nota') ?? ''),
      comment: String(data.get('comentario') ?? ''),
    };
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      validateTogether(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, input),
    );
    if (!result.ok) return fail(400, { step: 'together' as const, failure: result.reason });
    return { together: { count: result.count, skipped: result.skipped } };
  },
  borrar: async (event) => {
    await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      clearCorrections(correctionDeps(classroom), { ...downloadTarget(event), accessToken }),
    );
    return { cleared: true };
  },
};
