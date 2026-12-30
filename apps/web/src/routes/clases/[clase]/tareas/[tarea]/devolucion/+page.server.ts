import { randomUUID } from 'node:crypto';
import { commentNotesSchema, sendingChoices } from '@saerta/domain';
import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import { loadHandoverPage, markPassed, unmarkPassed } from '#lib/server/correction/handover.ts';
import { cancelSchedule, reactivateSchedule, scheduleSending } from '#lib/server/correction/schedule.ts';
import { prepareSending, recordNotes, settleDoubt } from '#lib/server/correction/sending.ts';
import { readClassroom } from '#server/classroom.server.ts';
import { correctionDeps, downloadTarget } from '#server/downloads.server.ts';
import type { Actions, PageServerLoad } from './$types';

const chosenSchema = z.array(z.object({ code: z.string(), version: z.string() })).max(500);
/** Lo ilegible cuenta como vacío: así los permisos se miran siempre. */
function list<T>(schema: z.ZodType<T[]>, raw: FormDataEntryValue | null): T[] {
  try {
    return schema.safeParse(JSON.parse(String(raw))).data ?? [];
  } catch {
    return [];
  }
}

export const load: PageServerLoad = (event) =>
  readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
    loadHandoverPage(correctionDeps(classroom), { ...downloadTarget(event), accessToken }),
  );

export const actions: Actions = {
  marcar: async (event) => {
    const data = await event.request.formData();
    const [code, version] = [String(data.get('trabajo') ?? ''), String(data.get('version') ?? '')];
    const marked = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      markPassed(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, code, version),
    );
    if (marked === null) error(404);
    return marked ? { done: 'marked' as const } : fail(409, { failure: 'stale' as const });
  },
  desmarcar: async (event) => {
    const code = String((await event.request.formData()).get('trabajo') ?? '');
    const found = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      unmarkPassed(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, code),
    );
    if (!found) error(404);
    return { done: 'unmarked' as const };
  },
  /** Comprueba y entrega a la página lo que la extensión va a enviar. */
  enviar: async (event) => {
    const data = await event.request.formData();
    const choice = sendingChoices.find((c) => c === data.get('que')) ?? 'both';
    const chosen = list(chosenSchema, data.get('trabajos'));
    const shipments = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      prepareSending(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, choice, chosen),
    );
    return shipments ? { shipments } : fail(409, { unsent: true });
  },
  /** Como `enviar`, pero lo deja guardado para esa hora. */
  programar: async (event) => {
    const data = await event.request.formData();
    const choice = sendingChoices.find((c) => c === data.get('que')) ?? 'both';
    const chosen = list(chosenSchema, data.get('trabajos'));
    const at = new Date(String(data.get('cuando')));
    const planned = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      scheduleSending(
        correctionDeps(classroom),
        { ...downloadTarget(event), accessToken },
        choice,
        chosen,
        at,
        randomUUID(),
      ),
    );
    if (planned === 'stale') return fail(409, { unsent: true });
    return planned === 'time' ? fail(400, { badTime: true }) : { planned };
  },
  activar: async (event) => {
    const planned = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      reactivateSchedule(correctionDeps(classroom), { ...downloadTarget(event), accessToken }),
    );
    return planned ? { planned } : fail(409, { unsent: true });
  },
  cancelar: async (event) => {
    await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      cancelSchedule(correctionDeps(classroom), { ...downloadTarget(event), accessToken }),
    );
    return { done: 'unscheduled' as const };
  },
  anotar: async (event) => {
    const notes = list(commentNotesSchema, (await event.request.formData()).get('notas'));
    const saved = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      recordNotes(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, notes),
    );
    return { saved };
  },
  aclarar: async (event) => {
    const data = await event.request.formData();
    const [code, published] = [String(data.get('trabajo') ?? ''), data.get('salio') === 'si'];
    const settled = await readClassroom(event, { inCourse: true }, (classroom, accessToken) =>
      settleDoubt(correctionDeps(classroom), { ...downloadTarget(event), accessToken }, code, published),
    );
    if (!settled) error(404);
    return { done: 'settled' as const };
  },
};
