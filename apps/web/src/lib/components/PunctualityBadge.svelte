<script lang="ts">
import type { Punctuality } from '@saerta/domain';
import LateBadge from '#lib/components/LateBadge.svelte';
import StateIcon from '#lib/components/StateIcon.svelte';
import { t } from '#lib/i18n/t.ts';

let { punctuality }: { punctuality: Punctuality } = $props();
</script>

{#if punctuality.status === 'late'}
  <LateBadge delay={punctuality.delay} />
{:else}
  <span class="state state-{punctuality.status}"><StateIcon name={punctuality.status} />{t(`punctuality.${punctuality.status}`)}</span>
{/if}
