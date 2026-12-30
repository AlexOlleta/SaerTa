<script lang="ts">
import { t } from '#lib/i18n/t.ts';
import type { PageProps } from './$types';

let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>{t('courses.title')} · {t('app.name')}</title>
</svelte:head>

<h1>{t('courses.title')}</h1>
{#if data.courses.length === 0}
  <p>{t('courses.empty')}</p>
{:else}
  <ul class="cards" data-sveltekit-preload-data="tap">
    {#each data.courses as course (course.id)}
      <li>
        <a href="/clases/{course.id}">{course.name}</a>
        {#if course.section}<span class="muted">{course.section}</span>{/if}
      </li>
    {/each}
  </ul>
{/if}
