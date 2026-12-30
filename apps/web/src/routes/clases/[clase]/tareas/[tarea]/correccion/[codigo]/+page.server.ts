import { error, fail, redirect } from '@sveltejs/kit';
import { downloadPath } from '#lib/correction-steps.ts';
import { loadReview, reopenWork, validateWork } from '#lib/server/correction/review.ts';
import { readClassroom } from '#server/classroom.server.ts';
import { correctionDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad } from './$types';

const LEVEL = 'nivel-';
const POINTS = 'puntos-';
const CODE = /^T\d{2,}-A\d{2,}$/;

export const load: PageServerLoad = async (event) => {
  const review = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    loadReview(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, event.params.codigo),
  );
  if (!review) error(404);
  if (review.progress.toReview > 0) redirect(303, downloadPath(event.params));
  const validated = event.url.searchParams.get('validado') ?? '';
  return { ...review, justValidated: CODE.test(validated) ? validated : null };
};

export const actions: Actions = {
  validar: async (event) => {
    const { clase, tarea, codigo } = event.params;
    const data = await event.request.formData();
    const text = (name: string) => String(data.get(name) ?? '');
    const byCriterion = (prefix: string) =>
      Object.fromEntries(
        [...data.keys()].filter((key) => key.startsWith(prefix)).map((key) => [key.slice(prefix.length), text(key)]),
      );
    const input = {
      levels: byCriterion(LEVEL),
      points: byCriterion(POINTS),
      grade: text('nota'),
      comment: text('comentario'),
    };
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      validateWork(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, codigo, input),
    );
    if (!result) error(404);
    if (!result.ok) return fail(400, { failure: result.reason });
    const list = `/clases/${clase}/tareas/${tarea}/correccion`;
    redirect(303, `${list}${result.next ? `/${result.next}` : ''}?validado=${codigo}`);
  },
  reabrir: async (event) => {
    const found = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      reopenWork(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, event.params.codigo),
    );
    if (!found) error(404);
    return { reopened: true };
  },
};
