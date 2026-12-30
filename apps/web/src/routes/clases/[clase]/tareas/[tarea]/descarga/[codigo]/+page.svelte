<script lang="ts">
import { busyForm } from '#lib/busy-form.svelte.ts';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import ButtonLink from '#lib/components/ButtonLink.svelte';
import WorkFiles from '#lib/components/WorkFiles.svelte';
import WorkOrigin from '#lib/components/WorkOrigin.svelte';
import { t } from '#lib/i18n/t.ts';
import { enhance } from '$app/forms';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
const reviewing = busyForm();
const download = $derived(`/clases/${data.course.id}/tareas/${data.work.id}/descarga`);
const work = (code: string, notes = data.onlyNotes) => `${download}/${code}${notes ? '?ver=avisos' : ''}`;
const pending = $derived(data.notes.filter((n) => !data.reviewed.includes(n)));
</script>

<svelte:head>
  <title>{t('viewer.title', { code: data.code })} · {data.work.title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb
  steps={[
    { href: `/clases/${data.course.id}`, label: data.course.title },
    { href: `/clases/${data.course.id}/tareas/${data.work.id}`, label: data.work.title },
    { href: download, label: t('download.title') },
  ]}
/>
<h1>{t('viewer.title', { code: data.code })}</h1>
<p>{t('viewer.intro')}</p>
{#if data.nearestNoted && data.noted < data.all}
  <nav class="filters" aria-label={t('viewer.filter')}>
    <a href={work(data.code, false)} aria-current={data.onlyNotes ? undefined : 'true'}>{t('viewer.all', { count: data.all })}</a>
    <a href={work(data.nearestNoted, true)} aria-current={data.onlyNotes ? 'true' : undefined}>
      {t('viewer.noted', { count: data.noted })}
    </a>
  </nav>
{/if}
<p class="muted">{t('viewer.position', { at: data.position, total: data.total })}</p>

<WorkOrigin code={data.code} name={data.name} link={data.link} originals={data.originals} notes={data.notes} reviewed={data.reviewed} />

<WorkFiles files={data.files} path={`${download}/${data.code}`} />

{#if form?.failure}<p class="notice" role="alert">{t(`download.error.${form.failure}`)}</p>{/if}
<nav class="viewer-nav" aria-label={t('viewer.works')}>
  {#if data.previous}<a href={work(data.previous)}>{t('viewer.previous', { code: data.previous })}</a>{/if}
  <div class="next">
    {#if pending.length > 0}
      <a href={data.next ? work(data.next) : download}>
        {data.next ? t('viewer.next', { code: data.next }) : t('viewer.back')}
      </a>
      <form method="POST" action="?/revisar" use:enhance={reviewing.submit}>
        {#each pending as note (note)}<input type="hidden" name="aviso" value={note} />{/each}
        <input type="hidden" name="siguiente" value={data.next ?? ''} />
        {#if data.onlyNotes}<input type="hidden" name="ver" value="avisos" />{/if}
        <BusyButton busy={reviewing.busy} icon="done">{t(data.next ? 'viewer.reviewedNext' : 'viewer.reviewedBack')}</BusyButton>
      </form>
    {:else if data.next}
      <a href={download}>{t('viewer.back')}</a>
      <ButtonLink href={work(data.next)}>{t('viewer.next', { code: data.next })}</ButtonLink>
    {:else}
      <ButtonLink href={download} icon="back">{t('viewer.back')}</ButtonLink>
    {/if}
  </div>
</nav>
