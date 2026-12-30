<script lang="ts">
import type { Planned, SendingChoice, Shipment, Shipping } from '@saerta/domain';
import BusyButton from '#lib/components/BusyButton.svelte';
import type { ExtensionChannel } from '#lib/extension-channel.svelte.ts';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import type { SubmitFunction } from '$app/forms';
import { enhance } from '$app/forms';
import { invalidateAll } from '$app/navigation';

// Repasar, quitar a alguien, elegir qué se envía y enviarlo (docs/specs/fase-4c.md).
interface Work {
  code: string;
  name: string | null;
  version: string;
  grade: number | null;
  comment: string;
  ships: Record<SendingChoice, Shipping>;
}
interface Props {
  works: Work[];
  /** Ya hay algo programado en esta tarea. */
  scheduled: boolean;
  extension: ExtensionChannel;
  /** Por qué no se ha enviado nada. Lo enseña la página, con la ventana ya cerrada. */
  failure: 'stale' | 'failed' | null;
}
let { works, scheduled, extension, failure = $bindable() }: Props = $props();
const CHOICES = ['both', 'comment', 'grade'] as const;
let withComment = $state(true);
let withGrade = $state(true);
/** Con quién se ha abierto y a quién se ha quitado aquí. */
let codes = $state<string[]>([]);
let left = $state<string[]>([]);
/** Hora del ordenador, como la da el campo de fecha. */
let when = $state('');
let badTime = $state(false);
let busy = $state(false);
let dialog = $state<HTMLDialogElement>();

/** Abre el repaso con estas entregas. Las de `unmarked` salen sin marcar. */
export function review(open: string[], what: SendingChoice = 'both', unmarked: string[] = []) {
  codes = open;
  left = unmarked;
  withComment = what !== 'grade';
  withGrade = what !== 'comment';
  badTime = false;
  dialog?.showModal();
}

/** Sin nada marcado, no se envía nada. */
const choice = $derived<SendingChoice | null>(
  withComment ? (withGrade ? 'both' : 'comment') : withGrade ? 'grade' : null,
);
const pool = $derived(works.filter((w) => codes.includes(w.code)));
const nameOf = (work: Work) => work.name || t('submissions.formerStudent');
const gets = ({ ships }: Work): SendingChoice | null => {
  const ship = choice && ships[choice];
  if (!ship?.ok) return null;
  return ship.comment && ship.grade ? 'both' : ship.comment ? 'comment' : 'grade';
};
const chosen = $derived(pool.filter((w) => gets(w) !== null && !left.includes(w.code)));
const groups = $derived(
  CHOICES.map((what) => ({ what, works: pool.filter((w) => gets(w) === what) })).filter((g) => g.works.length > 0),
);
const nothing = $derived(pool.filter((w) => gets(w) === null));
/** Solo se pregunta si hay de las dos cosas y todos pueden recibirlas. */
const asks = $derived.by(() => {
  const all = pool.map((w) => w.ships.both);
  return all.every((s) => s.ok) && all.some((s) => s.ok && s.comment) && all.some((s) => s.ok && s.grade);
});
const chosenJson = $derived(JSON.stringify(chosen.map(({ code, version }) => ({ code, version }))));

const submit: SubmitFunction = ({ cancel }) => {
  if (busy || chosen.length === 0) return cancel();
  busy = true;
  failure = null;
  badTime = false;
  return ({ result }) => {
    busy = false;
    if (result.type === 'failure' && result.data?.['badTime']) {
      badTime = true;
      return;
    }
    const data =
      result.type === 'success'
        ? (result.data as { shipments?: Shipment[]; planned?: Planned } | undefined)
        : undefined;
    dialog?.close();
    if (data?.shipments) extension.send(data.shipments);
    else if (data?.planned) {
      extension.plan(data.planned);
      invalidateAll();
    } else failure = result.type === 'failure' ? 'stale' : 'failed';
  };
};
</script>

<dialog bind:this={dialog} aria-labelledby="confirmar" class="confirm">
  <h2 id="confirmar">{t('send.confirm', { count: chosen.length })}</h2>
  <p class="notice">{t('send.warning')}</p>
  {#if asks}
    <fieldset class="send-choice">
      <legend>{t('send.choice')}</legend>
      <label class="level"><input type="checkbox" bind:checked={withGrade} /> {t('send.gradePart')}</label>
      <label class="level"><input type="checkbox" bind:checked={withComment} /> {t('send.comment')}</label>
    </fieldset>
    <div role="status">{#if choice === null}<p>{t('send.choice.none')}</p>{/if}</div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="confirm-list" role="region" aria-labelledby="confirmar" tabindex="0">
    {#each groups as group (group.what)}
      <h3>{t(`send.group.${group.what}`, { count: group.works.filter((w) => !left.includes(w.code)).length })}</h3>
      <ul class="confirm-who">
        {#each group.works as work (work.code)}
          <li>
            <label class="level">
              <input
                type="checkbox"
                checked={!left.includes(work.code)}
                onchange={(e) =>
                  (left = e.currentTarget.checked ? left.filter((c) => c !== work.code) : [...left, work.code])}
              />
              <strong>{nameOf(work)}</strong>
            </label>
            {#if group.what !== 'comment' && work.grade !== null}
              <p class="sent-grade">{t('send.grade', { grade: formatNumber(work.grade) })}</p>
            {/if}
            {#if group.what !== 'grade'}<p class="comment">{work.comment}</p>{/if}
          </li>
        {/each}
      </ul>
    {/each}
    {#if choice !== null && nothing.length > 0}
      <h3>{t('send.group.nothing', { count: nothing.length })}</h3>
      <ul>
        {#each nothing as work (work.code)}<li>{nameOf(work)}</li>{/each}
      </ul>
    {/if}
  </div>
  <form class="actions" method="POST" action="?/enviar" use:enhance={submit}>
    <input type="hidden" name="que" value={choice} />
    <input type="hidden" name="trabajos" value={chosenJson} />
    <BusyButton {busy} disabled={chosen.length === 0} icon="send">{t('send.now')}</BusyButton>
    <button type="button" class="secondary" onclick={() => dialog?.close()}>{t('send.cancel')}</button>
  </form>
  {#if extension.plans}
    <!-- Aparte: así un Intro en la fecha no puede enviar ahora. -->
    <details class="plan">
      <summary>{t('schedule.open')}</summary>
      <p>{t('schedule.help')}</p>
      <form class="actions" method="POST" action="?/programar" use:enhance={submit}>
        <input type="hidden" name="que" value={choice} />
        <input type="hidden" name="trabajos" value={chosenJson} />
        <input type="hidden" name="cuando" value={when && new Date(when).toISOString()} />
        <label class="field">{t('schedule.when')} <input type="datetime-local" step="any" required bind:value={when} /></label>
        <BusyButton {busy} disabled={chosen.length === 0} icon="schedule" secondary>{t('schedule.do')}</BusyButton>
      </form>
      {#if badTime}<p class="notice" role="alert">{t('schedule.time')}</p>{/if}
      {#if scheduled}<p>{t('schedule.replaces')}</p>{/if}
    </details>
  {/if}
</dialog>
