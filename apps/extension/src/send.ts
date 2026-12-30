// En la pestaña de la tanda: envía a este alumno, lo cuenta y pasa al siguiente.
import type { Shipment } from '@saerta/domain/sending';
import { ask } from './ask';
import type { Outcome } from './batch';
import { closeButton, element, panel, status } from './panel';
import { deliver } from './send-page';

interface Turn {
  work: Shipment;
  at: number;
  total: number;
}

/** `false`: esta pestaña no está enviando nada. */
export async function sendHere(key: string | null): Promise<boolean> {
  const turn = (await ask({ type: 'turn', key: key ?? '' })) as Turn | null;
  if (!turn) return false;
  const { work, at, total } = turn;
  const stop = element('button', { type: 'button' }, 'Parar después de este');
  stop.addEventListener('click', () => {
    ask({ type: 'stop' });
    stop.replaceWith(status('Se para al terminar este.'));
  });
  panel(element('h3', {}, `${at} de ${total}: ${work.name}`), status('Enviando… No toques esta pestaña.'), stop);
  const tell = (type: string) => ask({ type, key: work.key });
  const outcome: Outcome = await deliver(work, {
    mayPublish: async () => (await tell('may-publish')) === true,
    published: () => tell('published'),
    mayReturn: async () => (await tell('may-return')) === true,
  }).catch(() => 'return-doubt' as const);
  const after = (await ask({ type: 'result', key: work.key, outcome })) as { next: string | null } | null;
  if (after?.next) location.assign(after.next);
  else panel(status('Envío terminado. Mira el resultado en SaerTa.'), closeButton());
  return true;
}
