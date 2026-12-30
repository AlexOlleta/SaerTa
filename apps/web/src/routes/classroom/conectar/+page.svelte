<script lang="ts">
import ActionIcon from '#lib/components/ActionIcon.svelte';
import { t } from '#lib/i18n/t.ts';
import type { PageProps } from './$types';

let { data }: PageProps = $props();
const messages = {
  permiso: 'connect.error.permiso',
  bloqueado: 'connect.error.bloqueado',
  error: 'connect.error.error',
} as const;
</script>

<svelte:head>
  <title>{t('connect.title')} · {t('app.name')}</title>
</svelte:head>

<h1>{t('connect.title')}</h1>
{#if data.reason}
  <p class="notice" role="alert">{t(messages[data.reason])}</p>
{/if}
<p>{t('connect.intro')}</p>
<ul>
  <li>{t('connect.reads.courses')}</li>
  <li>{t('connect.reads.work')}</li>
  <li>{t('connect.reads.students')}</li>
</ul>
<p>{t('connect.limits')}</p>
<a class="button" href={data.start} data-sveltekit-reload data-sveltekit-preload-data="off">
  <ActionIcon name={data.reason ? 'refresh' : 'classroom'} />{t(data.reason ? 'connect.retry' : 'connect.button')}
</a>
