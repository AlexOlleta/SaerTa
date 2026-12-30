import { readClassroom } from '#server/classroom.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => ({
  courses: await readClassroom(event, { inCourse: false }, (client, token) => client.listCourses(token)),
});
