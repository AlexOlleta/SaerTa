import { showName } from '@saerta/domain';
import { fail, redirect } from '@sveltejs/kit';
import { STEP_PATHS } from '#lib/correction-steps.ts';
import { loadTaskPage } from '#lib/server/classroom/pages.ts';
import { savedInTask } from '#lib/server/correction/comments.ts';
import { resumeCorrection } from '#lib/server/correction/progress.ts';
import { assignCodes } from '#lib/server/downloads/download.ts';
import { submissionFilter } from '#lib/submission-filter.ts';
import { readClassroom } from '#server/classroom.server.ts';
import { correctionDeps, downloadDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
  const { clase: courseId, tarea: workId } = event.params;
  const filter = submissionFilter(event.url);
  return readClassroom(event, { inCourse: true }, async (client, token) => {
    const deps = correctionDeps(client);
    // Primero Classroom, que comprueba que la clase es suya.
    const page = await loadTaskPage(client, token, { courseId, workId }, deps.now());
    const { comments, started } = await savedInTask(deps, downloadTarget(event));
    return {
      ...page,
      submissions: page.submissions.map(({ given, ...s }) => {
        const comment = comments.get(s.id);
        return { ...s, comment: comment ? { ...comment, text: showName(comment.text, given) } : null };
      }),
      filter,
      started,
    };
  });
};

export const actions: Actions = {
  /** A devolver lo que ya tiene nota en borrador, sin pasar por la corrección. */
  publicar: async (event) => {
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      assignCodes(downloadDeps(classroom), { ...downloadTarget(event), accessToken }),
    );
    if (!result.ok) return fail(result.reason === 'ocupada' ? 409 : 500, { failure: result.reason });
    redirect(303, `/clases/${event.params.clase}/tareas/${event.params.tarea}/${STEP_PATHS.publish}`);
  },
  /** Empieza la corrección o la sigue por donde se quedó. */
  corregir: async (event) => {
    const result = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      resumeCorrection(
        { ...downloadDeps(classroom), ...correctionDeps(classroom) },
        { ...downloadTarget(event), accessToken },
      ),
    );
    if (!result.ok) return fail(result.reason === 'ocupada' ? 409 : 500, { failure: result.reason });
    redirect(303, `/clases/${event.params.clase}/tareas/${event.params.tarea}/${STEP_PATHS[result.step]}`);
  },
};
