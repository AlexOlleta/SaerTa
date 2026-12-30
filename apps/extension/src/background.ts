// Guarda en memoria lo que entrega la app y se lo da, de uno en uno, a la página de esa entrega.
import { extensionWorksSchema } from '@saerta/domain/extension';
import { goHome } from './home';
import { plan, plannedIds, runDue, unplan } from './planner';
import { find, markDone, markSeen, type Queue } from './queue';
import { begin, forget, fromClassroom, status, stop, tabClosed } from './sender';

const KEY = 'queue';
/** `storage.session`: solo en memoria, y se borra al cerrar Chrome. */
const read = async () => ((await chrome.storage.session.get(KEY))[KEY] as Queue | undefined) ?? null;
const save = (queue: Queue) => chrome.storage.session.set({ [KEY]: queue });

async function receive(raw: unknown, tabId: number, url: string): Promise<{ ok: boolean }> {
  const parsed = extensionWorksSchema.safeParse(raw);
  const first = parsed.data?.[0];
  if (!parsed.success || !first) return { ok: false };
  await save({ works: parsed.data, done: [], seen: [], tabId, url, sentAt: Date.now() });
  await chrome.tabs.create({ url: first.link });
  return { ok: true };
}

async function filled(key: string): Promise<unknown> {
  const queue = await read();
  if (!queue?.works.some((w) => w.key === key)) return null;
  const next = markDone(queue, key);
  await save(next);
  // La pestaña de la app puede estar cerrada.
  await chrome.tabs.sendMessage(queue.tabId, { type: 'filled' }).catch(() => {});
  return find(next, key);
}

/** La página pregunta por la entrega que tiene delante: cuenta como vista. */
async function look(key: string): Promise<unknown> {
  const queue = await read();
  const found = queue && find(queue, key);
  if (queue && found && !queue.seen.includes(key)) await save(markSeen(queue, key));
  return found;
}

async function back(): Promise<boolean> {
  const queue = await read();
  if (queue) await goHome(queue);
  return queue !== null;
}

async function answer(message: unknown, { origin, url, frameId, tab }: MessageSender): Promise<unknown> {
  if (typeof message !== 'object' || message === null || frameId !== 0 || tab?.id === undefined) return null;
  const { type, works, key, keys, planned, page } = message as Record<string, unknown>;
  if (origin === APP_ORIGIN) {
    if (type === 'works') return receive(works, tab.id, url ?? APP_ORIGIN);
    if (type === 'send') return begin(works, tab.id);
    if (type === 'plan') return plan(planned, page, tab.id);
    if (type === 'unplan') return unplan(page);
    if (type === 'status') return { ...(await status()), planned: await plannedIds() };
    if (type === 'saved') return forget(keys);
    return type === 'stop' ? stop() : null;
  }
  if (origin !== 'https://classroom.google.com') return null;
  if (type === 'stop') return stop();
  if (type === 'back') return back();
  if (typeof key !== 'string') return null;
  if (type === 'filled') return filled(key);
  if (type === 'find') return look(key);
  return fromClassroom(message as Record<string, unknown>, tab.id);
}

/** De uno en uno: dos mensajes a la vez leerían el mismo estado y uno pisaría al otro. */
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = last.then(work);
  last = result.catch(() => {});
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  inTurn(() => answer(message, sender)).then(respond, () => respond(null));
  return true;
});
const due = () => {
  inTurn(() => runDue()).catch(() => {});
};
chrome.alarms.onAlarm.addListener(due);
// Al abrir Chrome se pierden los trabajos y puede que la alarma: si ya era la hora, se pregunta.
chrome.runtime.onStartup.addListener(due);
chrome.tabs.onRemoved.addListener((tabId) => {
  inTurn(() => tabClosed(tabId)).catch(() => {});
});
