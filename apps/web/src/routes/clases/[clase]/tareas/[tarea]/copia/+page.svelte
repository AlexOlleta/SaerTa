<script lang="ts">
import { busyForm } from '#lib/busy-form.svelte.ts';
import ActionIcon from '#lib/components/ActionIcon.svelte';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import ButtonLink from '#lib/components/ButtonLink.svelte';
import DriveLink from '#lib/components/DriveLink.svelte';
import { t } from '#lib/i18n/t.ts';
import { enhance } from '$app/forms';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
// Al terminar se vacía: la confirmación vale para una vez.
const saving = busyForm({ reset: true });
const bringing = busyForm({ reset: true });
const working = $derived(saving.busy || bringing.busy);
const task = $derived(`/clases/${data.course.id}/tareas/${data.work.id}`);
const failure = $derived(form && 'failure' in form ? form.failure : null);
const hasLocal = $derived(data.files > 0 || data.corrections > 0);
/** Lo que se perdería al guardar: una copia de otro ordenador, o los adjuntos que aquí ya no están. */
const overCopy = $derived(data.copy !== null && (!data.copy.known || (data.files === 0 && data.copy.files > 0)));
</script>

<svelte:head>
  <title>{t('copy.title')} · {data.work.title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb
  steps={[
    { href: `/clases/${data.course.id}`, label: data.course.title },
    { href: task, label: data.work.title },
    { href: `${task}/descarga`, label: t('download.title') },
  ]}
/>
<h1>{t('copy.title')}</h1>
<p>{t('copy.intro')}</p>

{#if data.reason && !data.canCopy}
  <p class="notice" role="alert">{t(data.reason === 'permiso' ? 'copy.error.permiso' : 'connect.error.error')}</p>
{/if}
<div role="status">
  {#if working}
    <p>{t('copy.working')}</p>
  {:else if form && 'done' in form && form.done}
    <p>{t(`copy.${form.done}`, { count: form.works ?? 0 })}</p>
  {/if}
</div>
{#if form && 'done' in form && form.done && !working}
  <p><ButtonLink href="{task}/descarga" icon="back" secondary>{t('viewer.back')}</ButtonLink></p>
{/if}
{#if failure && !working}
  <p class="notice" role="alert">{t(`copy.error.${failure}`)}</p>
{:else if data.failure && !working}
  <p class="notice" role="alert">{t(`copy.error.${data.failure}`)}</p>
{/if}

{#if !data.canCopy}
  <p>{t('copy.permission')}</p>
  <p>
    <a class="button" href={data.connect} data-sveltekit-reload data-sveltekit-preload-data="off"><ActionIcon name="drive" />{t('copy.connect')}</a>
  </p>
{:else}
  <h2>{t('copy.here')}</h2>
  <p>
    {hasLocal
      ? t('copy.hereCount', { files: data.files, corrections: data.corrections })
      : t(data.coded ? 'copy.hereCodes' : 'copy.hereNothing')}
  </p>
  {#if data.coded}
    <form method="POST" action="?/guardar" use:enhance={saving.submit}>
      {#if overCopy}
        <p>
          <label>
            <input type="checkbox" name="sustituir" value="si" required />
            {t(data.copy?.known ? 'copy.replaceFiles' : 'copy.replaceCopy')}
          </label>
        </p>
      {/if}
      <BusyButton busy={saving.busy} disabled={bringing.busy} icon="drive">{t('copy.save')}</BusyButton>
    </form>
  {/if}

  {#if !data.failure}
    <h2>{t('copy.there')}</h2>
    {#if data.copy}
      <p class="title-row">
        {t('copy.thereCount', { date: data.copy.at ?? '—', files: data.copy.files })}
        {#if data.copy.folder}
          <DriveLink href="https://drive.google.com/drive/folders/{data.copy.folder}" label={t('copy.folder')} />
        {/if}
      </p>
      <p class="muted">{t(data.copy.known ? 'copy.known' : 'copy.unknown')}</p>
      <form method="POST" action="?/traer" use:enhance={bringing.submit}>
        {#if hasLocal}
          <p>
            <label><input type="checkbox" name="sustituir" value="si" required /> {t('copy.replaceLocal')}</label>
          </p>
        {/if}
        <BusyButton busy={bringing.busy} disabled={saving.busy} icon="download" secondary>{t('copy.bring')}</BusyButton>
      </form>
    {:else}
      <p>{t('copy.thereNothing')}</p>
    {/if}
  {/if}
  <p class="notice">{t('copy.manual')}</p>
{/if}
