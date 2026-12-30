import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// La portada son las clases.
export const load: PageServerLoad = () => redirect(303, '/clases');
