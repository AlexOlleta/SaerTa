<script lang="ts">
import type { DeliveryState, Punctuality } from '@saerta/domain';
import LateBadge from '#lib/components/LateBadge.svelte';
import StateIcon from '#lib/components/StateIcon.svelte';
import { t } from '#lib/i18n/t.ts';

// El estado principal, los mismos cuatro que distingue Classroom, y debajo lo que haya que añadir.
interface Props {
  state: DeliveryState;
  reclaimed: boolean;
  punctuality: Punctuality;
}
let { state, reclaimed, punctuality }: Props = $props();
const late = $derived((state === 'turnedIn' || state === 'returned') && punctuality.status === 'late');
</script>

<div class="delivery">
  <span class="state state-{state}"><StateIcon name={state} />{t(`submissions.state.${state}`)}</span>
  {#if reclaimed}<span class="state state-reclaimed"><StateIcon name="reclaimed" />{t('submissions.reclaimed')}</span>{/if}
  {#if late && punctuality.status === 'late'}
    <LateBadge delay={punctuality.delay} />
  {/if}
</div>
