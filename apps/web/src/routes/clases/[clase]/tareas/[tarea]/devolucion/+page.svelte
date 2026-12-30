<script lang="ts">
import type { Phase } from '@saerta/domain';
import { untrack } from 'svelte';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import CheckAll from '#lib/components/CheckAll.svelte';
import CorrectionSteps from '#lib/components/CorrectionSteps.svelte';
import DraftCard from '#lib/components/DraftCard.svelte';
import HandoverCard from '#lib/components/HandoverCard.svelte';
import ScheduleBox from '#lib/components/ScheduleBox.svelte';
import SendDialog from '#lib/components/SendDialog.svelte';
import SendStatus from '#lib/components/SendStatus.svelte';
import { extensionChannel } from '#lib/extension-channel.svelte.ts';
import { t } from '#lib/i18n/t.ts';
import { invalidateAll } from '$app/navigation';
import type { PageProps } from './$types';

// Cada alumno sale una vez, en la fase en la que está (docs/specs/fase-4.md, "Fases").
let { data, form }: PageProps = $props();
const task = $derived(`/clases/${data.course.id}/tareas/${data.work.id}`);
const review = $derived(`${task}/correccion`);
const all = $derived([...data.works, ...data.drafts]);
type Card = { code: string; status: string };
const inPhase = <P extends Phase>(phase: P) => ({
  phase,
  works: data.works.filter((w) => w.phase === phase),
  drafts: data.drafts.filter((w) => w.phase === phase),
  count: all.filter((w) => w.phase === phase).length,
});
const open = $derived([inPhase('check'), inPhase('draft'), inPhase('ready')].filter((p) => p.count > 0));
const done = $derived(inPhase('done'));

/** Lo que ha abierto o cerrado el docente. Si no ha tocado la ficha, se abre sola la que hay que revisar. */
let opened = $state<Record<string, boolean>>({});
const isOpen = ({ code, status }: Card) => opened[code] ?? status === 'check';
const toggle = (card: Card) => {
  opened[card.code] = !isOpen(card);
};
const allOpen = $derived(all.every(isOpen));
function toggleAll() {
  opened = Object.fromEntries(all.map(({ code }) => [code, !allOpen]));
}

let checking = $state(false);
let checked = $state(false);
async function check() {
  if (checking) return;
  checking = true;
  checked = false;
  try {
    await invalidateAll();
    checked = true;
  } finally {
    checking = false;
  }
}
const extension = extensionChannel(check);

let dialog = $state<SendDialog>();
let failure = $state<'stale' | 'failed' | null>(null);
/** Ya se le puso a mano otro comentario: no entra sin que se marque. */
const changed = $derived(data.works.filter((w) => w.state === 'changed').map((w) => w.code));
// Tampoco lo de Classroom, si hay algo validado aquí (ADR 0013).
let left = $state<string[]>(
  untrack(() => [...changed, ...(data.works.length > 0 ? data.drafts.map((w) => w.code) : [])]),
);
const canSend = $derived(extension.found === 'here' && extension.sends && !extension.sending?.running);
const ready = $derived(all.filter((w) => w.phase === 'ready').map((w) => w.code));
const chosen = $derived(ready.filter((code) => !left.includes(code)));
const toggled = (codes: string[], code: string, on: boolean) =>
  on ? codes.filter((c) => c !== code) : [...codes, code];
/** Aún sin borrador, pero con un comentario que ya puede salir solo. */
const commentOnly = $derived(all.filter((w) => w.phase === 'draft' && w.ships.comment.ok).map((w) => w.code));
/** Lo que puede rellenar la extensión, con su código. */
const fillable = $derived(
  data.extension.flatMap((item) => {
    const code = data.works.find((w) => w.link === item.link)?.code;
    return code ? [{ code, item }] : [];
  }),
);
const draftable = $derived(
  all.map((w) => w.code).filter((c) => fillable.some((f) => f.code === c) || (canSend && commentOnly.includes(c))),
);
/** A quién no se le hace nada en «Por poner en borrador». Aparte de `left`: aquí nada llega aún al alumnado. */
let skipped = $state<string[]>([]);
const drafting = $derived(draftable.filter((code) => !skipped.includes(code)));
const toFill = $derived(fillable.filter((f) => drafting.includes(f.code)).map((f) => f.item));
const toComment = $derived(commentOnly.filter((code) => drafting.includes(code)));
/** La casilla de una ficha, si en su fase se puede elegir. */
function pick(phase: Phase, code: string) {
  if (phase === 'ready' && canSend) {
    return { on: !left.includes(code), onpick: (on: boolean) => (left = toggled(left, code, on)) };
  }
  if (phase === 'draft' && extension.found === 'here' && draftable.includes(code)) {
    return { on: !skipped.includes(code), onpick: (on: boolean) => (skipped = toggled(skipped, code, on)) };
  }
  return undefined;
}
const scheduled = $derived(data.schedule && extension.planned.includes(data.schedule.id) ? data.schedule.codes : []);
const tags = (code: string) => (scheduled.includes(code) ? [t('handover.scheduled')] : []);
</script>

<svelte:head>
  <title>{t('handover.title')} · {data.work.title} · {t('app.name')}</title>
</svelte:head>

{#snippet cards({ phase, works, drafts }: ReturnType<typeof inPhase<Phase>>)}
  <div class="handovers">
    {#each works as work (work.code)}
      <HandoverCard
        {work}
        {review}
        open={isOpen(work)}
        ontoggle={() => toggle(work)}
        pick={pick(phase, work.code)}
        tags={tags(work.code)}
        byHand={data.byHand.includes(work.code)}
      />
    {/each}
    {#each drafts as work (work.code)}
      <DraftCard
        {work}
        open={isOpen(work)}
        ontoggle={() => toggle(work)}
        pick={pick(phase, work.code)}
        tags={tags(work.code)}
      />
    {/each}
  </div>
{/snippet}

<Breadcrumb
  steps={[
    { href: `/clases/${data.course.id}`, label: data.course.title },
    { href: task, label: data.work.title },
  ]}
/>
<CorrectionSteps progress={data.progress} {task} here="publish" />
<h1>{t('handover.title')}</h1>
<p>{t(data.drafts.length > 0 ? 'drafts.intro' : 'handover.intro')}</p>

{#if data.notValidated > 0}
  <p>{t('handover.notValidated', { count: data.notValidated })} <a href={review}>{t('correction.title')}</a></p>
{/if}
{#if data.rubricUnavailable}<p class="notice">{t('handover.rubricUnavailable')}</p>{/if}

{#if all.length > 0 || extension.sending}
  <div role="status">
    {#if extension.found === 'missing' && open.length > 0}<p class="notice">{t('extension.missing')}</p>{/if}
  </div>
  {#if extension.found === 'here' && !extension.sends && ready.length > 0}<p class="notice">{t('send.update')}</p>{/if}
  {#if data.schedule}
    {@const { codes, choice } = data.schedule}
    <ScheduleBox
      schedule={data.schedule}
      names={all.filter((w) => codes.includes(w.code)).map((w) => w.name || t('submissions.formerStudent'))}
      {extension}
      onreview={() => dialog?.review(codes, choice)}
    />
  {/if}
  <SendStatus taskKey={data.taskKey} {extension} {failure} />

  <div class="actions">
    <BusyButton type="button" busy={checking} onclick={check} secondary small>
      {t('handover.check')}<span class="visually-hidden"> {t('handover.checkHelp')}</span>
    </BusyButton>
    {#if all.length > 1}
      <button type="button" class="secondary small" onclick={toggleAll}>
        {t(allOpen ? 'handover.closeAll' : 'handover.openAll')}
      </button>
    {/if}
  </div>
  <div role="status">
    {#if form && 'done' in form && form.done}
      <p>{t(`handover.${form.done}`)}</p>
    {:else if checked}
      <p>{t('handover.checked')}</p>
    {/if}
  </div>
  {#if form && 'failure' in form && form.failure}<p class="notice" role="alert">{t('handover.stale')}</p>{/if}

  {#each open as group (group.phase)}
    <section aria-labelledby="fase-{group.phase}">
      <h2 id="fase-{group.phase}">{t(`phase.${group.phase}`, { count: group.count })}</h2>
      {#if group.phase !== 'ready' || canSend}<p>{t(`phase.${group.phase}.help`)}</p>{/if}
      {#if group.phase === 'draft' && extension.found === 'here'}
        <div class="actions phase-send">
          {#if draftable.length > 1}
            <CheckAll
              title={t('send.who')}
              able={draftable}
              chosen={drafting}
              onchoose={(codes) => (skipped = codes.length > 0 ? [] : draftable)}
            />
          {/if}
          {#if fillable.length > 0}
            <button type="button" disabled={toFill.length === 0} onclick={() => extension.fill($state.snapshot(toFill))}>
              {t('extension.send', { count: toFill.length })}
            </button>
          {/if}
          {#if canSend && commentOnly.length > 0}
            <button
              type="button"
              class="secondary"
              disabled={toComment.length === 0}
              onclick={() => dialog?.review(toComment, 'comment', changed)}
            >
              {t('send.commentOnly', { count: toComment.length })}
            </button>
          {/if}
        </div>
        {#if extension.refused === 'works'}<p class="notice" role="alert">{t('extension.refused')}</p>{/if}
      {:else if group.phase === 'ready' && canSend}
        <div class="actions phase-send">
          {#if ready.length > 1}
            <CheckAll
              title={t('send.who')}
              able={ready}
              {chosen}
              onchoose={(codes) => (left = codes.length > 0 ? [] : ready)}
            />
          {/if}
          <button type="button" disabled={chosen.length === 0} onclick={() => dialog?.review(chosen)}>
            <svg class="play" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
              <path d="M2 1l11 6-11 6z" fill="currentColor" />
            </svg>
            {t('send.review', { count: chosen.length })}
          </button>
        </div>
      {/if}
      {@render cards(group)}
    </section>
  {:else}
    {#if all.length > 0}<p>{t('handover.allDone')}</p>{/if}
  {/each}

  {#if done.count > 0}
    <details class="phase-done">
      <summary><h2>{t('phase.done', { count: done.count })}</h2></summary>
      {@render cards(done)}
    </details>
  {/if}
  {#if extension.found === 'here'}
    <SendDialog bind:this={dialog} works={all} scheduled={data.schedule !== null} {extension} bind:failure />
  {/if}
{:else if data.notValidated === 0}
  <p>{t('correction.noDownload')} <a href="{task}/descarga">{t('download.title')}</a></p>
{/if}
