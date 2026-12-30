<script lang="ts">
import type { Planned, SendingChoice } from '@saerta/domain';
import { onMount } from 'svelte';
import ActionIcon from '#lib/components/ActionIcon.svelte';
import BusyButton from '#lib/components/BusyButton.svelte';
import type { ExtensionChannel } from '#lib/extension-channel.svelte.ts';
import { formatDateTime } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import type { SubmitFunction } from '$app/forms';
import { enhance } from '$app/forms';

// Lo programado en esta tarea: activo, sin activar en Chrome o pasado de hora (docs/specs/fase-4c.md).
interface Props {
  schedule: { id: string; at: string; choice: SendingChoice; codes: string[] };
  names: string[];
  extension: ExtensionChannel;
  /** Repasar ahora lo que estaba programado. */
  onreview: () => void;
}
let { schedule, names, extension, onreview }: Props = $props();
let now = $state(Date.now());
let busy = $state(false);
let failed = $state(false);
onMount(() => {
  const timer = setInterval(() => {
    now = Date.now();
  }, 5000);
  return () => clearInterval(timer);
});
const at = $derived(new Date(schedule.at));
const active = $derived(extension.planned.includes(schedule.id));
const running = $derived(extension.sending?.running ?? false);
const stage = $derived(
  active || extension.found === 'waiting' ? 'active' : at.getTime() > now ? 'inactive' : running ? 'running' : 'missed',
);

const submit: SubmitFunction = ({ action, cancel }) => {
  if (busy) return cancel();
  busy = true;
  failed = false;
  return async ({ result, update }) => {
    busy = false;
    const data = result.type === 'success' ? (result.data as { planned?: Planned } | undefined) : undefined;
    if (data?.planned) extension.plan(data.planned);
    else if (action.search.includes('cancelar') && result.type === 'success') {
      extension.unplan();
      await update();
    } else failed = true;
  };
};
</script>

{#if stage !== 'running'}
  <section class="schedule" aria-labelledby="programado">
    <h2 id="programado">{t('schedule.title', { when: formatDateTime(at) ?? '' })}</h2>
    {#if stage === 'missed'}
      <p class="notice">{t('schedule.missed', { count: names.length })}</p>
    {:else}
      <p>{t(`schedule.${stage}`)}</p>
    {/if}
    <details>
      <summary>{t('schedule.who', { count: names.length })}</summary>
      <ul>
        {#each names as name, i (i)}<li>{name}</li>{/each}
      </ul>
    </details>
    <form class="actions" method="POST" action="?/cancelar" use:enhance={submit}>
      {#if stage === 'inactive' && extension.plans}
        <button formaction="?/activar"><ActionIcon name="schedule" />{t('schedule.activate')}</button>
      {/if}
      {#if stage === 'missed' && extension.sends}
        <button type="button" onclick={onreview}><ActionIcon name="send" />{t('schedule.review')}</button>
      {/if}
      <BusyButton {busy} icon="cancel" secondary>{t('schedule.cancel')}</BusyButton>
    </form>
    {#if failed}<p class="notice" role="alert">{t('send.stale')}</p>{/if}
  </section>
{/if}
