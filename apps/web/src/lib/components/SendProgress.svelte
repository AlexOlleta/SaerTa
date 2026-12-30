<script lang="ts">
import ActionIcon from '#lib/components/ActionIcon.svelte';
import type { ExtensionChannel } from '#lib/extension-channel.svelte.ts';
import { t } from '#lib/i18n/t.ts';

let { taskKey, extension }: { taskKey: string | null; extension: ExtensionChannel } = $props();
// La de otra tarea solo se enseña mientras está en marcha: hasta que acabe no se puede empezar otra.
const sending = $derived(extension.sending?.running || extension.sending?.task === taskKey ? extension.sending : null);
const results = $derived(sending?.results ?? []);
const problems = $derived(results.filter((r) => r.outcome !== 'sent'));
const total = $derived(sending?.total ?? 0);
</script>

<div role="status">
  {#if sending?.running}
    <p>{t('send.progress', { at: Math.min(results.length + 1, total), total })}</p>
    {#if sending.stopping}<p>{t('send.stopping')}</p>{/if}
  {:else if total > 0}
    <p>
      {t('send.over', { sent: results.length - problems.length, total })}
      {#if results.length < total}{t('send.left', { count: total - results.length })}{/if}
    </p>
  {/if}
</div>
{#if sending?.running && !sending.stopping}
  <button type="button" class="secondary" onclick={extension.stop}><ActionIcon name="stop" />{t('send.stop')}</button>
{/if}
{#if problems.length > 0}
  <h3>{t('send.problems')}</h3>
  <ul>
    {#each problems as { key, name, outcome, comment } (key)}
      <li>
        <strong>{name}</strong>: {t(`send.outcome.${outcome}`)}
        {#if comment}{t('send.half')}{/if}
      </li>
    {/each}
  </ul>
{/if}
{#if extension.unsaved}<p class="notice" role="alert">{t('send.unsaved')}</p>{/if}
