<script lang="ts">
import { busyForm } from '#lib/busy-form.svelte.ts';
import ActionIcon from '#lib/components/ActionIcon.svelte';
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import ButtonLink from '#lib/components/ButtonLink.svelte';
import CorrectionSteps from '#lib/components/CorrectionSteps.svelte';
import FolderPath from '#lib/components/FolderPath.svelte';
import NoteCheck from '#lib/components/NoteCheck.svelte';
import { t } from '#lib/i18n/t.ts';
import { enhance } from '$app/forms';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
const downloading = busyForm();
const removing = busyForm();
/** El primero por mirar, para empezar por él. Lo que no tiene fichero se confirma aquí. */
const unseen = $derived(data.rows.filter((r) => r.files.length > 0 && r.notes.some((n) => !r.reviewed.includes(n))));
const task = $derived(`/clases/${data.course.id}/tareas/${data.work.id}`);
/** Avisos que se están guardando. */
let saving = $state(0);
const working = $derived(downloading.busy);
</script>

{#snippet others()}
  <ButtonLink href="{task}/copia" icon="drive" secondary>{t('copy.link')}</ButtonLink>
  {#if data.rows.length > 0}
    <BusyButton form="borrar-ficheros" busy={removing.busy} disabled={working} icon="remove" secondary>{t('download.remove')}</BusyButton>
  {/if}
{/snippet}

<svelte:head>
  <title>{t('download.title')} · {data.work.title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb
  steps={[
    { href: `/clases/${data.course.id}`, label: data.course.title },
    { href: task, label: data.work.title },
  ]}
/>
<CorrectionSteps progress={data.progress} {task} here="download" />
<h1>{t('download.title')}</h1>
<p>{t('download.intro')}</p>

{#if data.reason && !data.canDownload}
  <p class="notice" role="alert">{t(data.reason === 'permiso' ? 'download.error.permiso' : 'connect.error.error')}</p>
{/if}
<div role="status">
  {#if working}
    <p>{t('download.working')}</p>
  {:else if form && 'done' in form}
    <p>{form.done === 0 ? t('download.nothing') : t('download.done', { count: form.done ?? 0 })}</p>
  {:else if form && 'removed' in form}
    <p>{t('download.removed')}</p>
  {/if}
</div>
{#if form && 'failure' in form && form.failure && !working}
  <p class="notice" role="alert">{t(`download.error.${form.failure}`)}</p>
{/if}

{#if data.canDownload}
  <form method="POST" action="?/descargar" use:enhance={downloading.submit}>
    <p>{t('download.pending', { count: data.turnedIn })}</p>
    {#if data.returned > 0}
      <p>
        <label><input type="checkbox" name="devueltas" value="si" /> {t('download.returned', { count: data.returned })}</label>
      </p>
    {/if}
    <div class="actions">
      <BusyButton busy={working} disabled={removing.busy} icon="download">{t(data.folder ? 'download.again' : 'download.button')}
      </BusyButton>
      {@render others()}
    </div>
  </form>
{:else}
  <p>{t('download.permission')}</p>
  <div class="actions">
    <a class="button" href={data.connect} data-sveltekit-reload data-sveltekit-preload-data="off">
      <ActionIcon name="drive" />{t('download.connect')}
    </a>
    {@render others()}
  </div>
{/if}

{#if data.rows.length > 0}
  <h2 id="ficheros">{t('download.files')}</h2>
  {#if data.folder}
    <FolderPath folder={data.folder} />
  {/if}
  {#if data.downloadedAt}<p class="muted">{t('download.date', { date: data.downloadedAt })}</p>{/if}
  <p class="notice">{t('download.review')}</p>
  {#if unseen.length > 0}
    <p>{t('download.howToReview')}</p>
    <p>
      <ButtonLink href="{task}/descarga/{unseen[0]?.code}?ver=avisos" secondary>
        {t('download.startReview', { count: unseen.length })}
      </ButtonLink>
    </p>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="table-scroll" role="region" aria-labelledby="ficheros" tabindex="0">
    <table>
      <thead>
        <tr>
          <th scope="col">{t('download.code')}</th>
          <th scope="col">{t('submissions.student')}</th>
          <th scope="col">{t('download.files')}</th>
          <th scope="col">{t('download.notes')}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.rows as row (row.code)}
          <tr>
            <th scope="row" class="nowrap">{row.code}</th>
            <td>{row.name || t('submissions.formerStudent')}</td>
            <td>
              {#if row.files.length > 0}
                <a href="{task}/descarga/{row.code}"
                  >{t('viewer.open')}<span class="visually-hidden"> {row.code}</span></a
                >
              {/if}
              {#each row.files as file (file)}<div class="nowrap">{file}</div>{:else}<span class="muted">{t('download.noFile')}</span>{/each}
            </td>
            <td>
              {#if row.notes.length > 0}
                <ul class="note-checks">
                  {#each row.notes as note (note)}
                    <li><NoteCheck code={row.code} {note} reviewed={row.reviewed.includes(note)} onsaving={(change) => (saving += change)} /></li>
                  {/each}
                </ul>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <!-- Al final: es lo último que se hace aquí. -->
  <div class="next-step" aria-live="polite">
    {#if saving > 0}
      <p><span class="spinner" aria-hidden="true"></span>{t('download.saving')}</p>
    {:else if data.progress.toReview > 0}
      <p>{t('download.toReview', { count: data.progress.toReview })}</p>
    {:else}
      <p><ButtonLink href="{task}/correccion" icon="validate">{t('steps.next.validate')}</ButtonLink></p>
    {/if}
  </div>
  <form id="borrar-ficheros" method="POST" action="?/borrar" use:enhance={removing.submit}></form>
{/if}
