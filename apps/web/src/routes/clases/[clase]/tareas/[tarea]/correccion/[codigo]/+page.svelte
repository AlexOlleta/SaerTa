<script lang="ts">
import { busyForm } from '#lib/busy-form.svelte.ts';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import ClassroomLink from '#lib/components/ClassroomLink.svelte';
import CorrectionSteps from '#lib/components/CorrectionSteps.svelte';
import ResourceList from '#lib/components/ResourceList.svelte';
import ReviewForm from '#lib/components/ReviewForm.svelte';
import Splitter from '#lib/components/Splitter.svelte';
import TaskInstructions from '#lib/components/TaskInstructions.svelte';
import WorkFiles from '#lib/components/WorkFiles.svelte';
import WorkOrigin from '#lib/components/WorkOrigin.svelte';
import { t } from '#lib/i18n/t.ts';
import { enhance } from '$app/forms';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
const task = $derived(`/clases/${data.course.id}/tareas/${data.work.id}`);
const list = $derived(`${task}/correccion`);
const reopening = busyForm();
/** Lo que ocupa el trabajo, si se ha movido la barra. Se mantiene al pasar de un trabajo a otro. */
let share = $state<number | null>(null);
</script>

<svelte:head>
  <title>{t('review.title', { code: data.code })} · {data.work.title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb
  steps={[
    { href: `/clases/${data.course.id}`, label: data.course.title },
    { href: task, label: data.work.title },
    { href: list, label: t('correction.title') },
  ]}
/>
<CorrectionSteps progress={data.progress} {task} here="validate" />
<h1>{t('review.title', { code: data.code })}</h1>
<div role="status">
  {#if form && 'reopened' in form}
    <p>{t('review.reopened')}</p>
  {:else if !form && data.justValidated}
    <p>{t('correction.validatedNow', { code: data.justValidated })}</p>
  {/if}
</div>
{#if data.resubmitted}<p class="notice">{t('correction.resubmitted')}</p>{/if}

<div
  class="review"
  style:--work={share === null ? null : `${share}fr`}
  style:--correction={share === null ? null : `${100 - share}fr`}
>
  <!-- Se queda a la vista al bajar por la rúbrica; con tabindex, se desplaza también con el teclado. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section class="review-work" aria-label={t('review.work')} tabindex="0">
    {#if data.byHand}
      <div class="title-row">
        <h2>{data.name || t('submissions.formerStudent')}</h2>
        {#if data.link}<ClassroomLink href={data.link} />{/if}
      </div>
    {:else}
      <WorkOrigin code={data.code} name={data.name} link={data.link} originals={data.originals} notes={data.notes} reviewed={data.reviewed} />
    {/if}
    <TaskInstructions text={data.work.description} />
    {#if data.files.length > 0}
      <WorkFiles files={data.files} path={`${task}/descarga/${data.code}`} />
    {:else if data.byHand && (data.originals.length > 0 || data.answer)}
      <h3>{t('submissions.work')}</h3>
      {#if data.punctuality.status === 'missing' || data.punctuality.status === 'assigned'}<p>{t('review.unfinished')}</p>{/if}
      {#if data.originals.length > 0}<ResourceList resources={data.originals} />{/if}
      {#if data.answer}<p class="answer">{data.answer}</p>{/if}
    {:else}
      <p>{t(data.byHand ? 'review.byHand' : 'review.noFiles')}</p>
    {/if}
  </section>
  <Splitter bind:share />
  <section aria-labelledby="correccion">
    <h2 id="correccion">{t('review.correction')}</h2>
    <!-- Otro trabajo, u otra validación, es otro formulario. -->
    {#key `${data.code} ${data.validation?.at ?? ''} ${data.proposal?.at.getTime() ?? ''}`}
      <ReviewForm
        rubric={data.rubric.status === 'ok' ? data.rubric.rubric : null}
        rubricPoints={data.rubric.status === 'ok' ? data.rubric.maxPoints : null}
        maxPoints={data.work.maxPoints}
        punctuality={data.punctuality}
        code={data.code}
        given={data.given}
        proposal={data.proposal}
        validation={data.validation}
        failure={form && 'failure' in form ? (form.failure ?? null) : null}
      />
    {/key}
    {#if data.validation}
      <form method="POST" action="?/reabrir" use:enhance={reopening.submit}>
        <p class="muted">{t('review.reopenHelp')}</p>
        <BusyButton busy={reopening.busy} icon="undo" secondary>{t('review.reopen')}</BusyButton>
      </form>
    {/if}
  </section>
</div>

{#if data.previous || data.next}
  <nav class="viewer-nav" aria-label={t('viewer.works')}>
    {#if data.previous}<a href="{list}/{data.previous}">{t('viewer.previous', { code: data.previous })}</a>{/if}
    {#if data.next}<a class="next" href="{list}/{data.next}">{t('viewer.next', { code: data.next })}</a>{/if}
  </nav>
{/if}
