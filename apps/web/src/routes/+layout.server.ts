import { getDemo } from '#server/auth.server.ts';
import type { LayoutServerLoad } from './$types';

// Al navegador solo llega el nombre para mostrar.
export const load: LayoutServerLoad = ({ locals }) => ({
  demo: getDemo() !== null,
  user: locals.user ? { displayName: locals.user.name ?? locals.user.email } : null,
});
