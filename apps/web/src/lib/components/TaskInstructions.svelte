<script lang="ts">
import { t } from '#lib/i18n/t.ts';

/** El enunciado de la tarea, plegado. Sin él, nada. */
let { text }: { text: string } = $props();
</script>

{#if text}
  <details class="instructions">
    <summary>{t('task.instructions')}</summary>
    <p class="description">{text}</p>
  </details>
{/if}
