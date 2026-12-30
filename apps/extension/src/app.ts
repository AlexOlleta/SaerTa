import { ask } from './ask';

// En la página de SaerTa: dice que la extensión está y lleva lo que el docente manda al pulsar un botón.
const say = (message: object) => window.postMessage({ from: 'extension', ...message }, APP_ORIGIN);
/** `sends`: esta versión también publica y devuelve; `plans`: y a una hora. */
const greet = () => say({ type: 'here', sends: true, plans: true });
const tellStatus = async () => {
  const status = await ask({ type: 'status' });
  if (status) say({ type: 'status', ...(status as object) });
};

window.addEventListener('message', async (event: MessageEvent<unknown>) => {
  if (event.source !== window || event.origin !== APP_ORIGIN) return;
  const { from, type, works, keys, planned } = (event.data ?? {}) as Record<string, unknown>;
  if (from !== 'app') return;
  if (type === 'hello') {
    greet();
    await tellStatus();
  }
  if (type === 'works' || type === 'send') {
    const answer = (await ask({ type, works })) as { ok?: boolean } | null;
    say({ type: answer?.ok ? 'taken' : 'refused', what: type });
  }
  if (type === 'plan' || type === 'unplan') {
    // La página la pone la extensión, no quien manda el mensaje.
    const answer = (await ask({ type, planned, page: location.pathname })) as { ok?: boolean } | null;
    if (type === 'plan' && !answer?.ok) say({ type: 'refused', what: type });
    await tellStatus();
  }
  if (type === 'stop') await ask({ type });
  if (type === 'saved') {
    await ask({ type, keys });
    await tellStatus();
  }
});

chrome.runtime.onMessage.addListener((message) => {
  const { type, ...rest } = (message ?? {}) as { type?: string };
  if (type === 'filled' || type === 'status') say({ type, ...rest });
  return undefined;
});
greet();
