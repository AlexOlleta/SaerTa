<script lang="ts">
import SendProgress from '#lib/components/SendProgress.svelte';
import type { ExtensionChannel } from '#lib/extension-channel.svelte.ts';
import { t } from '#lib/i18n/t.ts';

// Cómo va o cómo acabó un envío. Se cuenta aunque ya no quede nadie por devolver.
interface Props {
  taskKey: string | null;
  extension: ExtensionChannel;
  failure: 'stale' | 'failed' | null;
}
let { taskKey, extension, failure }: Props = $props();
const told = $derived(
  extension.sending?.running ||
    (extension.sending && extension.sending.task === taskKey) ||
    extension.unsaved ||
    failure !== null ||
    extension.refused === 'plan' ||
    extension.refused === 'send',
);
</script>

{#if extension.found === 'here' && told}
  <section aria-labelledby="enviar">
    <h2 id="enviar">{t('send.title')}</h2>
    <SendProgress {taskKey} {extension} />
    {#if failure}<p class="notice" role="alert">{t(`send.${failure}`)}</p>{/if}
    {#if extension.refused === 'plan'}<p class="notice" role="alert">{t('schedule.refused')}</p>{/if}
    {#if extension.refused === 'send'}<p class="notice" role="alert">{t('send.refused')}</p>{/if}
  </section>
{/if}
