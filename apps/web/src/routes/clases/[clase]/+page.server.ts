import { loadCoursePage } from '#lib/server/classroom/pages.ts';
import { getAuthDeps } from '#server/auth.server.ts';
import { readClassroom } from '#server/classroom.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) =>
  readClassroom(event, { inCourse: true }, (client, token) =>
    loadCoursePage(client, token, event.params.clase, getAuthDeps().now()),
  );
