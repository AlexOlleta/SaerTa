<script lang="ts">
import { busyForm } from '#lib/busy-form.svelte.ts';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import ClassroomLink from '#lib/components/ClassroomLink.svelte';
import DriveLink from '#lib/components/DriveLink.svelte';
import ResourceList from '#lib/components/ResourceList.svelte';
import RubricTable from '#lib/components/RubricTable.svelte';
import SubmissionTable from '#lib/components/SubmissionTable.svelte';
import TaskInstructions from '#lib/components/TaskInstructions.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import { SUBMISSION_FILTERS, type SubmissionFilter } from '#lib/submission-filter.ts';
import { enhance } from '$app/forms';
import { replaceState } from '$app/navigation';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
const correcting = busyForm();
const publishing = busyForm();
const work = $derived(data.work);
const path = $derived(`/clases/${data.course.id}/tareas/${work.id}`);

// El filtro se aplica aquí, sin volver a pedir nada; la dirección cambia para poder recargar o volver.
let filter = $derived<SubmissionFilter>(data.filter);
let filtered = $state(false);
/** «Asignadas» solo sale si hay alguna: con la fecha pasada, nunca. */
const filters = $derived(
  SUBMISSION_FILTERS.filter((f) => f.filter !== 'assigned' || filter === 'assigned' || data.counts.assigned > 0),
);
const shown = $derived(data.submissions.filter((s) => filter === 'all' || s.state === filter));
function choose(event: MouseEvent & { currentTarget: HTMLAnchorElement }, next: SubmissionFilter) {
  // Con Ctrl y similares, el enlace se abre en otra pestaña como cualquier otro.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  replaceState(event.currentTarget.href, {});
  filter = next;
  filtered = true;
}
</script>

<svelte:head>
  <title>{work.title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb steps={[{ href: `/clases/${data.course.id}`, label: [data.course.name, data.course.section].filter(Boolean).join(' · ') }]} />
<div class="title-row">
  <h1>{work.title}</h1>
  {#if work.link}<ClassroomLink href={work.link} />{/if}
  {#if work.folderLink}<DriveLink href={work.folderLink} label={t('task.folder')} />{/if}
</div>
<p class="muted">
  {#if work.kind !== 'assignment'}{t(`tasks.kind.${work.kind}`)} ·{/if}
  {work.due ? t('tasks.due', { date: work.due }) : t('tasks.noDue')} ·
  {work.maxPoints === null ? t('tasks.ungraded') : t('tasks.points', { points: formatNumber(work.maxPoints) })}
</p>
<TaskInstructions text={work.description} />
{#if work.materials.length > 0}
  <details class="materials">
    <summary>{t('task.materials')}</summary>
    <ResourceList resources={work.materials} />
  </details>
{/if}

{#if data.rubric.status === 'ok'}
  <details class="rubric">
    <summary>
      {data.rubric.maxPoints === null
        ? t('rubric.title')
        : t('rubric.titlePoints', { points: formatNumber(data.rubric.maxPoints) })}
    </summary>
    <RubricTable rubric={data.rubric.rubric} />
  </details>
{:else if data.rubric.status === 'unavailable'}
  <p class="notice">{t('rubric.unavailable')}</p>
{:else}
  <p class="muted">{t('rubric.none')}</p>
{/if}

<h2 id="entregas">{t('submissions.title')}</h2>
<nav class="filters" aria-label={t('submissions.filters')} data-sveltekit-preload-data="off">
  {#each filters as { filter: option, param } (option)}
    <a
      href={param ? `${path}?estado=${param}` : path}
      aria-current={filter === option ? 'true' : undefined}
      onclick={(event) => choose(event, option)}
    >
      {t(`submissions.filter.${option}`)} ({data.counts[option]})
    </a>
  {/each}
</nav>
{#if data.submissions.length > 0}
  <div class="actions">
    <form method="POST" action="?/corregir" use:enhance={correcting.submit}>
      <BusyButton busy={correcting.busy} icon="edit">{t(data.started ? 'correction.continue' : 'correction.start')}</BusyButton>
    </form>
    {#if data.drafts > 0}
      <form method="POST" action="?/publicar" use:enhance={publishing.submit}>
        <BusyButton busy={publishing.busy} icon="publish" secondary>{t('drafts.publish', { count: data.drafts })}</BusyButton>
      </form>
    {/if}
  </div>
  {#if form?.failure}<p class="notice" role="alert">{t(`download.error.${form.failure}`)}</p>{/if}
{/if}
<div class:filtered>
  {#if shown.length === 0}
    <p>{t('submissions.empty')}</p>
  {:else}
    <SubmissionTable submissions={shown} comments={data.submissions.some((s) => s.comment)} />
  {/if}
</div>
