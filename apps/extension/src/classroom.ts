// En Classroom: un panel que solo aparece en la entrega de un trabajo mandado desde SaerTa.
import type { ExtensionWork } from '@saerta/domain/extension';
import { submissionKey } from '@saerta/domain/submission-key';
import { ask, connected } from './ask';
import { type Failure, fill, readPage } from './page';
import { closeButton, element, panel, panelOpen, removePanel, status } from './panel';
import { plan, writeNumber } from './plan';
import type { Found } from './queue';
import { sendHere } from './send';

const FAILURES: Record<Failure, string> = {
  page: 'No reconozco esta página como la entrega de este alumno. No se ha escrito nada: hazlo a mano.',
  criteria: 'La rúbrica de Classroom no coincide con la que validaste. No se ha escrito nada.',
  max: 'Los puntos máximos no coinciden con los que validaste. No se ha escrito nada.',
  moved: 'Has cambiado de página mientras se rellenaba. Vuelve a esta entrega y revísala.',
  unsaved: 'Classroom no ha recogido todo. Recarga la página, revisa lo que hay y vuelve a intentarlo.',
};
const askWork = (message: object) => ask(message) as Promise<Found | null>;

let shown: string | null = null;
let busy = false;
/** De qué envío es lo que se enseña. */
let current: number | null = null;
/** Envío cerrado al terminar: en esta pestaña ya no vuelve a salir, para poder repasar en Classroom. */
let over: number | null = null;

/** Trae SaerTa al frente. La pestaña de Classroom se queda como está. */
function backButton(sentAt: number, className = ''): Node {
  const button = element('button', { type: 'button', className }, 'Volver a SaerTa');
  button.addEventListener('click', async () => {
    if (await ask({ type: 'back' })) {
      over = sentAt;
      removePanel();
    } else button.replaceWith(status('No se ha podido. Vuelve tú a la pestaña de SaerTa.'));
  });
  return button;
}

/** Cómo seguir. `tried`: con este ya se ha hecho lo que se podía. */
function wayOut({ next, sentAt, skipped }: Found, tried: boolean): Node[] {
  const close = closeButton(() => {
    if (!next && tried) over = sentAt;
  });
  if (!next)
    return [
      element('p', {}, tried ? 'No quedan más.' : 'Es el último.'),
      backButton(sentAt, tried ? '' : 'secondary'),
      close,
    ];
  const follow = element('p', {}, element('a', { href: next.link }, `Siguiente: ${next.name}`));
  // Quien se ha saltado alguno puede volver a por él o dejarlo así.
  return skipped === null
    ? [follow, close]
    : [
        follow,
        element('p', {}, `Ya has pasado por todos. Sin rellenar: ${skipped}.`),
        backButton(sentAt, 'secondary'),
        close,
      ];
}

function summary({ criteria, grade, maxPoints }: ExtensionWork): Node[] {
  const number = (value: number) => writeNumber(value, 'es');
  const rows = criteria.map((c) => element('li', {}, `${c.title}: ${number(c.points)} de ${number(c.max)}`));
  return [
    element(
      'ul',
      {},
      ...rows,
      element('li', {}, element('strong', {}, `Nota: ${number(grade)} de ${number(maxPoints)}`)),
    ),
  ];
}

async function run(found: Found): Promise<void> {
  const { work } = found;
  if (busy) return;
  busy = true;
  // Una pestaña abierta de antes puede tener a la vista lo de otro envío: se empieza de nuevo con lo de ahora.
  if ((await askWork({ type: 'find', key: work.key }))?.sentAt !== found.sentAt) {
    busy = false;
    shown = null;
    return;
  }
  panel(element('h3', {}, work.name), status('Rellenando… No cambies de página.'));
  const failure = await fill(work).catch(() => 'page' as const);
  busy = false;
  if (failure) {
    panel(element('h3', {}, work.name), status(FAILURES[failure]), retry(found), ...wayOut(found, true));
    return;
  }
  const after = await askWork({ type: 'filled', key: work.key });
  panel(
    element('h3', {}, work.name),
    status('Rúbrica y nota puestas en borrador. El comentario y la devolución se envían después, desde SaerTa.'),
    ...wayOut(after ?? found, true),
  );
}

function retry(found: Found): Node {
  const button = element('button', { type: 'button' }, 'Volver a intentarlo');
  button.addEventListener('click', () => offer(found));
  return button;
}

/** `null` si no se reconoce la página. */
function check(work: ExtensionWork) {
  const page = readPage(work);
  return page && plan(work, page.state);
}

async function offer(found: Found): Promise<void> {
  const { work } = found;
  const steps = check(work);
  if (!steps?.ok) {
    panel(
      element('h3', {}, work.name),
      status(FAILURES[steps?.reason ?? 'page']),
      retry(found),
      ...wayOut(found, true),
    );
    return;
  }
  if (steps.same) {
    // Cuenta como hecho: si no, «Siguiente» no se acabaría nunca.
    const after = found.done ? found : await askWork({ type: 'filled', key: work.key });
    if (submissionKey(location.href) !== work.key) return;
    const text = 'La rúbrica y la nota ya están como las validaste.';
    panel(element('h3', {}, work.name), status(text), ...wayOut(after ?? found, true));
    return;
  }
  const button = element(
    'button',
    { type: 'button' },
    steps.replaces ? 'Sustituir lo que hay' : 'Rellenar en borrador',
  );
  button.addEventListener('click', () => {
    // Si entretanto han aparecido otros puntos, primero se avisa.
    const now = check(work);
    if (now?.ok && now.replaces && !steps.replaces) offer(found);
    else run(found);
  });
  const warning = steps.replaces
    ? [element('p', { className: 'warning' }, 'Ya hay puntos o nota puestos y son distintos.')]
    : [];
  panel(element('h3', {}, work.name), ...summary(work), ...warning, button, ...wayOut(found, found.done));
}

/** La pestaña que envía no ofrece rellenar. Se pregunta una vez: cada entrega de la tanda es una carga nueva. */
let sending: Promise<boolean> | null = null;

/** Classroom cambia de entrega sin recargar: se mira la dirección cada poco. */
async function look(): Promise<void> {
  if (busy) return;
  const key = submissionKey(location.href);
  sending ??= sendHere(key);
  if (await sending) return;
  if (!connected()) {
    clearInterval(timer);
    if (panelOpen()) panel(status('La extensión se ha actualizado. Recarga esta página para seguir.'), closeButton());
    return;
  }
  if (key === shown) return;
  shown = key;
  removePanel();
  const found = key ? await askWork({ type: 'find', key }) : null;
  current = found?.sentAt ?? null;
  if (!found || current === over) return;
  // El contenido tarda más que la dirección, y la rúbrica, más que el nombre y la nota.
  for (let tries = 0; tries < 40 && !check(found.work)?.ok; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (shown !== key || submissionKey(location.href) !== key) return;
  }
  if (shown === key) offer(found);
}
/** Al volver a una pestaña que ya estaba abierta, puede haber otro envío. */
async function renew(): Promise<void> {
  if (document.visibilityState !== 'visible' || busy || !shown) return;
  const found = await askWork({ type: 'find', key: shown });
  if ((found?.sentAt ?? null) !== current) shown = null;
}
document.addEventListener('visibilitychange', renew);
const timer = setInterval(look, 500);
