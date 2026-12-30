<script lang="ts">
import StatusTag from '#lib/components/StatusTag.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import { correctionTones } from '#lib/tone.ts';

let { state, grade }: { state: keyof typeof correctionTones; grade: number | null } = $props();
</script>

<StatusTag tone={correctionTones[state]}>
  {t(`correction.state.${state}`)}
  {#if grade !== null}· <span class="visually-hidden">{t('correction.gradeWord')}</span> {formatNumber(grade)}{/if}
</StatusTag>
