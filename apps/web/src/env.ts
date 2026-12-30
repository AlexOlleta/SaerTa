import { defineEnvVars } from '@sveltejs/kit/env';

/** Variable opcional: vacía o ausente cuenta como no configurada. */
const optional = (description: string) => ({ description, schema: (v: string | undefined) => v?.trim() || undefined });

// Variables privadas. Ejemplo en `.env.example`. SvelteKit valida este fichero también al compilar:
// por eso todas son opcionales aquí y las obligatorias las exige `readAuthConfig` al arrancar.
export const variables = defineEnvVars({
  GOOGLE_CLIENT_ID: optional('Obligatoria al arrancar. ID de cliente OAuth de Google (app Interna).'),
  GOOGLE_CLIENT_SECRET: optional('Obligatoria al arrancar. Secreto del cliente OAuth; nunca en el repositorio.'),
  SAERTA_DOMINIO_CENTRO: optional('Obligatoria al arrancar. Dominio de Workspace: solo sus cuentas entran.'),
  SAERTA_MODO_DEMO: optional('1 activa los datos inventados y el Google falso. Solo con dominio .test.'),
  SAERTA_DEMO_SEMILLA: optional('Semilla de los datos inventados en modo demo. Por defecto, 2026.'),
  SAERTA_CARPETA_ENTREGAS: optional(
    'Carpeta de las descargas, fuera del proyecto. Por defecto, SaerTa en la personal.',
  ),
  K_SERVICE: optional('La define Cloud Run. Con ella, el modo demo no arranca.'),
});
