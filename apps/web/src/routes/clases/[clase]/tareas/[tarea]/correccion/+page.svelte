<script lang="ts">
import { busyForm } from '#lib/busy-form.svelte.ts';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import ButtonLink from '#lib/components/ButtonLink.svelte';
import ByHandTable from '#lib/components/ByHandTable.svelte';
import CorrectionSteps from '#lib/components/CorrectionSteps.svelte';
import CorrectionTable from '#lib/components/CorrectionTable.svelte';
import ExternalLink from '#lib/components/ExternalLink.svelte';
import PromptBox from '#lib/components/PromptBox.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import { enhance } from '$app/forms';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
const task = $derived(`/clases/${data.course.id}/tareas/${data.work.id}`);
const points = $derived(data.rubric.points);
const failure = $derived(form && 'failure' in form ? form : null);
const firstProposal = $derived(data.works.find((w) => w.state === 'proposed'));
/** Los mismos números que el paso de arriba. */
const validated = $derived(data.progress.steps.find((s) => s.id === 'validate'));
const canAsk = $derived(data.rubric.status !== 'unavailable' && data.works.some((w) => w.canPrepare));

const preparing = busyForm();
const reading = busyForm({ reset: true });
const clearing = busyForm();

// Se conserva al pegar la respuesta, que también es un formulario.
let prepared = $state<{ prompt: string; attachments: string[] } | null>(null);
$effect(() => {
  if (form && 'prepared' in form && form.prepared) prepared = form.prepared;
});
const shown = $derived(form && 'prepared' in form && form.prepared ? form.prepared : prepared);
</script>

<svelte:head>
  <title>{t('correction.title')} · {data.work.title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb
  steps={[
    { href: `/clases/${data.course.id}`, label: data.course.title },
    { href: task, label: data.work.title },
  ]}
/>
<CorrectionSteps progress={data.progress} {task} here="validate" />
<h1>{t('correction.title')}</h1>

{#if !form && data.justValidated}
  <p role="status">{t('correction.validatedNow', { code: data.justValidated })} {t('correction.allDone')}</p>
{/if}

{#if validated && validated.done > 0}
  <p>
    {t('correction.validatedCount', { done: validated.done, total: validated.total })}
    <ButtonLink href="{task}/devolucion" icon="publish" secondary={data.progress.current === 'validate'}>{t('steps.next.publish')}</ButtonLink>
  </p>
{/if}

{#if data.rubric.status === 'unavailable'}
  <p class="notice">{t('correction.rubricUnavailable')}</p>
{:else if data.rubric.status === 'none'}
  {#if data.works.length > 0}<p>{t('correction.noRubric')}</p>{/if}
{:else if points !== null && data.work.maxPoints !== null && points !== data.work.maxPoints}
  <p class="notice">
    {t('correction.pointsMismatch', { rubric: formatNumber(points), task: formatNumber(data.work.maxPoints) })}
  </p>
{/if}
{#if data.notDownloaded > 0}
  <p>
    {data.works.length === 0
      ? t('correction.noDownload')
      : t('correction.notDownloaded', { count: data.notDownloaded })}
    <a href="{task}/descarga">{t('download.title')}</a>
  </p>
{:else if data.works.length + data.byHand.length === 0}
  <p>{t('correction.nothing')} <a href={task}>{t('correction.backToTask')}</a></p>
{/if}

{#if data.works.length > 0}
  <h2 id="trabajos">{t('correction.works')}</h2>
  <p>{t('correction.worksHelp')}</p>
  <form method="POST" action="?/preparar" use:enhance={preparing.submit}>
    <CorrectionTable works={data.works} path="{task}/correccion" />
    <details class="guidance" open={data.guidance !== ''}>
      <summary>{t('correction.guidance')}</summary>
      <label class="visually-hidden" for="indicaciones">{t('correction.guidanceLabel')}</label>
      <p class="muted" id="indicaciones-ayuda">{t('correction.guidanceHelp')}</p>
      <textarea
        id="indicaciones"
        name="indicaciones"
        rows="4"
        maxlength={data.maxGuidance}
        aria-describedby="indicaciones-ayuda"
        value={data.guidance}
      ></textarea>
    </details>
    {#if failure?.step === 'prepare'}
      <p class="notice" role="alert">
        {t(`correction.error.${failure.failure}`, { max: formatNumber(data.maxGuidance) })}
      </p>
    {/if}
    <BusyButton busy={preparing.busy} disabled={!canAsk} icon="ai">{t('correction.prepare')}</BusyButton>
  </form>

  <h2>{t('correction.copyTitle')}</h2>
  {#if shown}
    <p>
      {t('correction.copyHelp')}
      <ExternalLink href="https://gemini.google.com/app">{t('correction.gemini')}</ExternalLink>
    </p>
    <PromptBox prompt={shown.prompt} attachments={shown.attachments} folder={data.folder} />
  {:else}
    <p class="muted">{t('correction.copyWaiting')}</p>
  {/if}

  <h2>{t('correction.pasteTitle')}</h2>
  <form method="POST" action="?/leer" use:enhance={reading.submit}>
    <label class="field">
      {t('correction.reply')}
      <textarea name="respuesta" rows="6" required spellcheck="false"></textarea>
    </label>
    {#if failure?.step === 'read'}
      <p class="notice" role="alert">{t(`correction.error.${failure.failure}`)}</p>
    {/if}
    <BusyButton busy={reading.busy} icon="paste">{t('correction.read')}</BusyButton>
  </form>

  <!-- Junto a la respuesta pegada: arriba quedaría fuera de la vista. -->
  <div role="status">
    {#if form && 'reply' in form && form.reply}
      <div class="notice">
        <p>{t('correction.saved', { count: form.reply.saved })}</p>
        {#if form.reply.incomplete.length > 0}
          <p>{t('correction.incomplete', { codes: form.reply.incomplete.join(', ') })}</p>
        {/if}
        {#if form.reply.skipped.length > 0}
          <p>{t('correction.skipped', { codes: form.reply.skipped.join(', ') })}</p>
        {/if}
        {#if form.reply.discarded > 0}<p>{t('correction.discarded', { count: form.reply.discarded })}</p>{/if}
        {#if firstProposal}
          <p><ButtonLink href="{task}/correccion/{firstProposal.code}" icon="look">{t('correction.startReview')}</ButtonLink></p>
        {/if}
      </div>
    {:else if form && 'cleared' in form}
      <p>{t('correction.cleared')}</p>
    {/if}
  </div>
{/if}

{#if data.byHand.length > 0}
  <h2 id="a-mano">{t('correction.byHand')}</h2>
  <p>{t('correction.byHandHelp')}</p>
  <ByHandTable
    works={data.byHand}
    path="{task}/correccion"
    maxPoints={data.work.maxPoints}
    saved={form && 'together' in form && form.together ? form.together : null}
    failure={failure?.step === 'together' ? failure.failure : null}
  />
{/if}

{#if data.hasCorrections}
  <details class="danger-zone">
    <summary>{t('correction.clear')}</summary>
    <form method="POST" action="?/borrar" use:enhance={clearing.submit}>
      <p>{t('correction.clearHelp')}</p>
      <BusyButton busy={clearing.busy} icon="remove" secondary>{t('correction.clearButton')}</BusyButton>
    </form>
  </details>
{/if}
