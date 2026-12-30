<script lang="ts">
import type { ShownComment } from '@saerta/domain';
import StatusTag from '#lib/components/StatusTag.svelte';
import { t } from '#lib/i18n/t.ts';
import { commentTones } from '#lib/tone.ts';

let { comment }: { comment: ShownComment } = $props();
/** Los largos se pliegan a unas líneas: si no, la tabla se haría interminable. */
const LONG = 140;
</script>

{#if comment.text.length > LONG}
  <details class="long-comment"><summary>{comment.text}</summary></details>
{:else}
  <p class="answer">{comment.text}</p>
{/if}
<StatusTag tone={commentTones[comment.state]}>{t(`submissions.comment.${comment.state}`)}</StatusTag>
{#if comment.state === 'doubt'}<span class="muted">{t('submissions.comment.doubtHelp')}</span>{/if}
