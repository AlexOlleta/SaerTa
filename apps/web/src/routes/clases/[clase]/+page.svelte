<script lang="ts">
import Breadcrumb from '#lib/components/Breadcrumb.svelte';
import ClassroomLink from '#lib/components/ClassroomLink.svelte';
import DriveLink from '#lib/components/DriveLink.svelte';
import { t } from '#lib/i18n/t.ts';
import type { PageProps } from './$types';

let { data }: PageProps = $props();
const title = $derived([data.course.name, data.course.section].filter(Boolean).join(' · '));
</script>

<svelte:head>
  <title>{title} · {t('app.name')}</title>
</svelte:head>

<Breadcrumb />
<div class="title-row">
  <h1>{title}</h1>
  <ClassroomLink href={data.course.link} />
  {#if data.course.folderLink}<DriveLink href={data.course.folderLink} label={t('course.folder')} />{/if}
</div>

<h2>{t('tasks.title')}</h2>
{#if data.work.length === 0}
  <p>{t('tasks.empty')}</p>
{:else}
  <ul class="cards tasks" data-sveltekit-preload-data="tap">
    {#each data.work as task (task.id)}
      <li class="task-{task.status}">
        <div>
          <a href="/clases/{data.course.id}/tareas/{task.id}">{task.title}</a>
          <p class="muted">
            {#if task.kind !== 'assignment'}{t(`tasks.kind.${task.kind}`)} ·{/if}
            {task.due ? t('tasks.due', { date: task.due }) : t('tasks.noDue')}
          </p>
        </div>
        {#if task.turnedIn > 0}
          <span class="badge">{t(task.turnedIn === 1 ? 'tasks.turnedIn.one' : 'tasks.turnedIn', { count: task.turnedIn })}</span>
        {:else if task.status === 'done'}
          <span class="task-check"><span aria-hidden="true">✓</span><span class="visually-hidden">{t('tasks.done')}</span></span>
        {/if}
      </li>
    {/each}
  </ul>
{/if}
