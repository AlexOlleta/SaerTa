<script lang="ts">
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';

// Si un trabajo lleva rúbrica, nota o comentario. Además del color, lo que está va sobre un fondo.
type Props = { kind: 'rubric' | 'comment'; has: boolean } | { kind: 'grade'; grade: number | null };
let props: Props = $props();
const has = $derived(props.kind === 'grade' ? props.grade !== null : props.has);
const label = $derived(
  props.kind === 'grade' && props.grade !== null
    ? t('handover.has.grade', { grade: formatNumber(props.grade) })
    : t(`handover.${has ? 'has' : 'lacks'}.${props.kind}` as 'handover.lacks.grade'),
);
</script>

<span class="content-mark" class:has class:number={props.kind === 'grade'} title={label}>
  {#if props.kind === 'grade'}
    <span aria-hidden="true">{props.grade === null ? '–' : formatNumber(props.grade)}</span>
  {:else}
    <svg class="line-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {#if props.kind === 'rubric'}
        <path d="M4 6h16M4 12h10M4 18h13" stroke-width="3.5" />
      {:else}
        <path d="M4 4.5h16v11.5H11L6.5 20v-4H4zM8 8.5h8M8 12h5" />
      {/if}
    </svg>
  {/if}
  <span class="visually-hidden">{label}</span>
</span>
