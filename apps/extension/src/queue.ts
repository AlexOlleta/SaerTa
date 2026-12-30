// Los trabajos que ha entregado la app: cuál toca en cada página y cuál va después.
import type { ExtensionWork } from '@saerta/domain/extension';

export interface Queue {
  works: ExtensionWork[];
  /** Claves de los ya rellenados. */
  done: string[];
  /** Claves de los que se han tenido delante, rellenados o no. */
  seen: string[];
  /** Pestaña de la app, para avisarla. */
  tabId: number;
  /** Página de la app desde la que se mandaron, para volver. */
  url: string;
  /** Cuándo se mandaron: distingue un envío del siguiente. */
  sentAt: number;
}

export interface Found {
  sentAt: number;
  work: ExtensionWork;
  done: boolean;
  /** El siguiente sin rellenar, en el orden de la clase y volviendo al principio. */
  next: { name: string; link: string } | null;
  /** Cuántos faltan por rellenar, si ya se ha pasado por todos. */
  skipped: number | null;
}

export function find({ works, done, seen, sentAt }: Queue, key: string): Found | null {
  const at = works.findIndex((w) => w.key === key);
  const work = works[at];
  if (!work) return null;
  const next = [...works.slice(at + 1), ...works.slice(0, at)].find((w) => !done.includes(w.key));
  const every = works.every((w) => w.key === key || seen.includes(w.key) || done.includes(w.key));
  return {
    sentAt,
    work,
    done: done.includes(key),
    next: next ? { name: next.name, link: next.link } : null,
    skipped: every ? works.filter((w) => !done.includes(w.key)).length : null,
  };
}

export const markSeen = (queue: Queue, key: string): Queue => ({ ...queue, seen: [...new Set([...queue.seen, key])] });
export const markDone = (queue: Queue, key: string): Queue => ({ ...queue, done: [...new Set([...queue.done, key])] });
