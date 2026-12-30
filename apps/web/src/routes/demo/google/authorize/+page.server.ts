// Google falso del modo demo: elegir cuenta al entrar y permitir o denegar los permisos de Classroom.
// Con el modo apagado, 404.
import { CLASSROOM_SCOPES, DRIVE_COPY_SCOPE, DRIVE_SCOPE, type FakeAuthorizeRequest } from '@saerta/integrations';
import { error, fail, redirect } from '@sveltejs/kit';
import { callbackPath } from '#lib/server/auth/login.ts';
import { classroomCallbackPath } from '#lib/server/classroom/connect.ts';
import { getDemo } from '#server/auth.server.ts';
import type { Actions, PageServerLoad } from './$types';

function demoOr404() {
  const demo = getDemo();
  if (!demo) error(404);
  return demo;
}

const check = (url: URL) =>
  demoOr404().oidc.checkAuthorize(url.searchParams, [url.origin + callbackPath, url.origin + classroomCallbackPath]);

const wantsClassroom = ({ scopes }: FakeAuthorizeRequest) => CLASSROOM_SCOPES.some((s) => scopes.includes(s));

/** La cuenta propuesta: el permiso se concede para la cuenta de la sesión. */
const hintedAccount = ({ loginHint }: FakeAuthorizeRequest) =>
  demoOr404().accounts.find((a) => a.email.toLowerCase() === loginHint?.toLowerCase()) ?? null;

/** Vuelve a la app como lo haría Google, a uno de sus callbacks ya comprobados. */
function backToApp(request: FakeAuthorizeRequest, params: Record<string, string>): never {
  redirect(303, `${new URL(request.redirectUri).pathname}?${new URLSearchParams({ ...params, state: request.state })}`);
}

export const load: PageServerLoad = ({ url }) => {
  const demo = demoOr404();
  const result = check(url);
  if (!result.ok) console.warn('demo: petición de acceso rechazada', result.reason);
  const consent = result.ok && wantsClassroom(result.request);
  const account = result.ok && consent ? hintedAccount(result.request) : null;
  return {
    domain: demo.deps.config.allowedDomain,
    valid: result.ok && (!consent || account !== null),
    consentEmail: account?.email ?? null,
    asksDrive: result.ok && result.request.scopes.includes(DRIVE_SCOPE),
    asksCopy: result.ok && result.request.scopes.includes(DRIVE_COPY_SCOPE),
    accounts: result.ok && !consent ? demo.accounts.map(({ subject, name, email }) => ({ subject, name, email })) : [],
  };
};

export const actions: Actions = {
  default: async ({ url, request }) => {
    const { oidc } = demoOr404();
    const result = check(url);
    if (!result.ok) return fail(400, { invalid: true });
    const form = await request.formData();
    const consent = wantsClassroom(result.request);
    if (consent && form.get('decision') !== 'permitir') backToApp(result.request, { error: 'access_denied' });
    const subject = consent ? hintedAccount(result.request)?.subject : form.get('cuenta');
    const code = typeof subject === 'string' ? oidc.issueCode(result.request, subject) : null;
    if (!code) return fail(400, { invalid: true });
    backToApp(result.request, { code });
  },
};
