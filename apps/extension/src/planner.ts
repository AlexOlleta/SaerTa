// Envíos a una hora. Los trabajos, solo en memoria; en el disco, la hora y la página, sin nada de nadie.
import { plannedSchema, type Shipment, standingSchema } from '@saerta/domain/sending';
import { begin, isRunning } from './sender';

const PLANS = 'plans';
const WORKS = 'works-';
const ALARM = 'send';
/** Con más retraso no sale sin preguntar. */
export const LATE_MS = 10 * 60_000;
/** Si hay otro envío en marcha, se vuelve a mirar. */
const RETRY_MS = 60_000;

interface Plan {
  at: string;
  /** Página de la app donde se programó. */
  page: string;
  appTabId: number;
}
type Plans = Record<string, Plan>;
const read = async () => ((await chrome.storage.local.get(PLANS))[PLANS] as Plans | undefined) ?? {};
const worksOf = async (id: string) =>
  ((await chrome.storage.session.get(WORKS + id))[WORKS + id] as Shipment[] | undefined) ?? null;

async function save(plans: Plans): Promise<void> {
  await chrome.storage.local.set({ [PLANS]: plans });
  const times = Object.values(plans).map((p) => Date.parse(p.at));
  if (times.length === 0) await chrome.alarms.clear(ALARM);
  else await chrome.alarms.create(ALARM, { when: Math.min(...times) });
}

/** Los que están listos para salir: los demás, la app ofrece activarlos otra vez. */
export async function plannedIds(): Promise<string[]> {
  const ids = Object.keys(await read());
  const works = await Promise.all(ids.map(worksOf));
  return ids.filter((_, at) => works[at]);
}

export async function plan(raw: unknown, page: unknown, appTabId: number): Promise<{ ok: boolean }> {
  const parsed = plannedSchema.safeParse(raw);
  if (!parsed.success || typeof page !== 'string' || !/^\/clases\/[^?#]+\/devolucion$/.test(page)) return { ok: false };
  const { id, at, works } = parsed.data;
  // Una por página: programar otra vez sustituye.
  const others = Object.entries(await read()).filter(([, p]) => p.page !== page);
  await chrome.storage.session.set({ [WORKS + id]: works });
  await save({ ...Object.fromEntries(others), [id]: { at, page, appTabId } });
  return { ok: true };
}

export async function unplan(page: unknown): Promise<null> {
  await save(Object.fromEntries(Object.entries(await read()).filter(([, p]) => p.page !== page)));
  return null;
}

/** Lo que sigue como se repasó, según la app. `null`: cancelado. Lanza si la app no contesta. */
async function standing(id: string): Promise<Set<string> | null> {
  const response = await fetch(`${APP_ORIGIN}/programado/${id}`, { credentials: 'omit', redirect: 'error' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('la app no contesta');
  const { standing: items } = standingSchema.parse(await response.json());
  return new Set(items.map((i) => `${i.key} ${i.version}`));
}

/** `ask`: no puede salir solo y hay que preguntar al docente. */
async function launch(id: string, { at, appTabId }: Plan, now: number): Promise<'done' | 'ask'> {
  const works = await worksOf(id);
  if (!works || now - Date.parse(at) > LATE_MS) return 'ask';
  try {
    const good = await standing(id);
    if (!good) return 'done';
    const left = works.filter((w) => good.has(`${w.key} ${w.version}`));
    if (left.length === 0) return 'done';
    return (await begin(left, appTabId)).ok ? 'done' : 'ask';
  } catch {
    return 'ask';
  }
}

/** Ha sonado la alarma, o Chrome acaba de abrirse. */
export async function runDue(now = Date.now()): Promise<void> {
  const plans = await read();
  const due = Object.entries(plans)
    .filter(([, p]) => Date.parse(p.at) <= now)
    .sort(([, a], [, b]) => Date.parse(a.at) - Date.parse(b.at));
  for (const [id, plan] of due) {
    if (await isRunning()) {
      // Los trabajos siguen guardados: si pasa el margen, preguntará.
      await save(plans);
      await chrome.alarms.create(ALARM, { when: now + RETRY_MS });
      return;
    }
    // Se quita antes de empezar: pase lo que pase, no sale dos veces.
    delete plans[id];
    await save(plans);
    const result = await launch(id, plan, now);
    await chrome.storage.session.set({ [WORKS + id]: null });
    if (result === 'ask') await chrome.tabs.create({ url: APP_ORIGIN + plan.page });
  }
  await save(plans);
}
