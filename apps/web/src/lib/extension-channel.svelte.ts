// Habla con la extensión de Chrome (apps/extension) por mensajes de esta misma página. Solo recibe trabajos
// cuando el docente pulsa un botón.
import type { CommentNote, ExtensionWork, Planned, Shipment } from '@saerta/domain';
import { onMount } from 'svelte';
import { deserialize } from '$app/forms';

export type Outcome =
  | 'sent'
  | 'changed'
  | 'draft'
  | 'selected'
  | 'row'
  | 'dialog'
  | 'returned'
  | 'resubmitted'
  | 'page'
  | 'moved'
  | 'stopped'
  | 'comment-doubt'
  | 'return-doubt';
export interface Sending {
  /** De qué tarea es la tanda. */
  task: string | null;
  running: boolean;
  stopping: boolean;
  total: number;
  results: { key: string; name: string; outcome: Outcome; comment: boolean }[];
  notes: CommentNote[];
  /** Envíos programados que esperan su hora. */
  planned?: string[];
}
type Message =
  | { from: 'extension'; type: 'here'; sends?: boolean; plans?: boolean }
  | { from: 'extension'; type: 'refused' | 'taken'; what?: 'works' | 'send' | 'plan' }
  | { from: 'extension'; type: 'filled' }
  | ({ from: 'extension'; type: 'status' } & Sending);

/** Guarda qué comentarios han salido. Devuelve los guardados; `null` si no se ha podido. */
async function save(notes: CommentNote[]): Promise<string[] | null> {
  const body = new FormData();
  body.set('notas', JSON.stringify(notes));
  try {
    const response = await fetch('?/anotar', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
    const result = deserialize<{ saved: string[] }, never>(await response.text());
    return result.type === 'success' ? (result.data?.saved ?? []) : null;
  } catch {
    return null;
  }
}

/** `onchange`: algo ha cambiado en Classroom y hay que volver a comprobar. */
export function extensionChannel(onchange: () => void) {
  let found = $state<'waiting' | 'here' | 'missing'>('waiting');
  let sends = $state(false);
  let plans = $state(false);
  let planned = $state.raw<string[]>([]);
  let refused = $state<'works' | 'send' | 'plan' | null>(null);
  let sending = $state.raw<Sending | null>(null);
  let unsaved = $state(false);
  let saving = false;
  /** Son de otra tarea: se guardan al abrir la suya. */
  const foreign = new Set<string>();
  const say = (message: object) => window.postMessage({ from: 'app', ...message }, location.origin);

  async function hearStatus(status: Sending) {
    const before = sending;
    sending = status;
    if (status.planned) planned = status.planned;
    const mine = status.notes.filter((n) => !foreign.has(n.key));
    if (mine.length > 0 && !saving) {
      saving = true;
      const saved = await save(mine);
      saving = false;
      unsaved = saved === null;
      if (saved === null) return;
      for (const { key } of mine) if (!saved.includes(key)) foreign.add(key);
      // La extensión contesta con el estado de ahora.
      if (saved.length > 0) say({ type: 'saved', keys: saved });
      if (!sending?.running) onchange();
    } else if (before?.running && !status.running) onchange();
  }
  function hear(event: MessageEvent<Message | null>) {
    const message = event.data;
    if (event.source !== window || event.origin !== location.origin || message?.from !== 'extension') return;
    found = 'here';
    if (message.type === 'here') {
      sends = message.sends === true;
      plans = message.plans === true;
    }
    if (message.type === 'refused') refused = message.what ?? 'works';
    if (message.type === 'filled') onchange();
    if (message.type === 'status') hearStatus(message);
  }
  onMount(() => {
    window.addEventListener('message', hear);
    say({ type: 'hello' });
    const timer = setTimeout(() => {
      if (found === 'waiting') found = 'missing';
    }, 1000);
    return () => {
      window.removeEventListener('message', hear);
      clearTimeout(timer);
    };
  });
  const hand = (type: 'works' | 'send', works: ExtensionWork[] | Shipment[]) => {
    refused = null;
    say({ type, works });
  };
  return {
    get found() {
      return found;
    },
    get sends() {
      return sends;
    },
    get plans() {
      return plans;
    },
    get planned() {
      return planned;
    },
    get refused() {
      return refused;
    },
    get sending() {
      return sending;
    },
    get unsaved() {
      return unsaved;
    },
    fill: (works: ExtensionWork[]) => hand('works', works),
    send: (works: Shipment[]) => hand('send', works),
    plan: (planned: Planned) => {
      refused = null;
      say({ type: 'plan', planned });
    },
    unplan: () => say({ type: 'unplan' }),
    stop: () => say({ type: 'stop' }),
  };
}
export type ExtensionChannel = ReturnType<typeof extensionChannel>;
