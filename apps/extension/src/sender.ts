// La parte del envío que vive en segundo plano: decide, y anota antes de cada pulsación sin vuelta atrás.
import { shipmentsSchema } from '@saerta/domain/sending';
import { type Batch, createBatch, current, finish, halt, isOutcome, type Ledger, requestStop, snapshot } from './batch';

const BATCH = 'batch';
const LEDGER = 'ledger';
const readBatch = async () => ((await chrome.storage.session.get(BATCH))[BATCH] as Batch | undefined) ?? null;
/** En el disco, porque tiene que sobrevivir a un cierre: solo códigos, sin nombre ni texto. */
const readLedger = async () => ((await chrome.storage.local.get(LEDGER))[LEDGER] as Ledger | undefined) ?? {};
const note = async (key: string, entry: Ledger[string]) =>
  chrome.storage.local.set({ [LEDGER]: { ...(await readLedger()), [key]: entry } });

export const status = async () => snapshot(await readBatch(), await readLedger());

async function save(batch: Batch): Promise<void> {
  await chrome.storage.session.set({ [BATCH]: batch });
  // La pestaña de la app puede estar cerrada: al volver a abrirla, pregunta.
  await chrome.tabs.sendMessage(batch.appTabId, { type: 'status', ...(await status()) }).catch(() => {});
}

export const isRunning = async () => (await readBatch())?.running ?? false;

export async function begin(raw: unknown, appTabId: number): Promise<{ ok: boolean }> {
  const parsed = shipmentsSchema.safeParse(raw);
  const [first] = parsed.data ?? [];
  const [running, ledger] = [(await readBatch())?.running, await readLedger()];
  // Con algo sin guardar en la app no se empieza: podría repetirse un comentario.
  if (!parsed.success || !first || running || parsed.data.some((w) => ledger[w.key])) return { ok: false };
  const batch = createBatch(parsed.data, appTabId);
  await save(batch);
  const tab = await chrome.tabs.create({ url: first.link });
  await save(tab.id === undefined ? halt(batch) : { ...batch, tabId: tab.id });
  return { ok: tab.id !== undefined };
}

export async function stop(): Promise<null> {
  const batch = await readBatch();
  if (batch?.running) await save(requestStop(batch, Date.now()));
  return null;
}

/** La app ya ha guardado estos. */
export async function forget(keys: unknown): Promise<null> {
  if (!Array.isArray(keys)) return null;
  const ledger = await readLedger();
  await chrome.storage.local.set({
    [LEDGER]: Object.fromEntries(Object.entries(ledger).filter(([key]) => !keys.includes(key))),
  });
  return null;
}

export async function tabClosed(tabId: number): Promise<void> {
  const batch = await readBatch();
  if (batch?.running && batch.tabId === tabId) await save(halt(batch));
}

/** Lo que pide la página de Classroom. Solo se atiende a la pestaña de la tanda. */
export async function fromClassroom(message: Record<string, unknown>, tabId: number): Promise<unknown> {
  const { type, key, outcome } = message;
  const batch = await readBatch();
  const work = batch && current(batch);
  if (!batch || !work || batch.tabId !== tabId) return null;
  const place = { at: batch.results.length + 1, total: batch.works.length };
  const entry = (await readLedger())[work.key];
  // Está en otra página: alguien ha tocado la pestaña.
  if (key !== work.key) {
    if (type === 'turn') await save(halt(batch));
    return null;
  }
  switch (type) {
    case 'turn':
      // Se quedó a medias al publicar: no se vuelve a intentar.
      if (entry && entry.state !== 'published') {
        await note(work.key, { ...entry, state: 'doubt' });
        await save(finish(batch, 'comment-doubt', false));
        return null;
      }
      await save({ ...batch, begun: Date.now() });
      return { ...place, work: entry ? { ...work, comment: null } : work, published: !!entry };
    case 'may-publish':
      if (entry || batch.begun === null) return false;
      await note(work.key, { version: work.version, state: 'started' });
      return true;
    case 'published':
      await note(work.key, { version: work.version, state: 'published' });
      return true;
    case 'may-return':
      return batch.begun !== null;
    case 'result': {
      if (!isOutcome(outcome)) return null;
      if (outcome === 'comment-doubt') await note(work.key, { version: work.version, state: 'doubt' });
      const next = finish(batch, outcome, entry?.state === 'published');
      await save(next);
      return { ...place, next: current(next)?.link ?? null };
    }
    default:
      return null;
  }
}
