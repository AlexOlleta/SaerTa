<script lang="ts">
import { t } from '#lib/i18n/t.ts';

// Casilla de la cabecera que marca o desmarca toda la columna. A medias, se ve a medias.
interface Props {
  /** Título de la columna. */
  title: string;
  /** Lo que se marca de una vez. */
  able: string[];
  chosen: string[];
  onchoose: (codes: string[]) => void;
  /** Para dar nombre a la tabla con el título, sin lo de «marcar todos». */
  id?: string;
}
let { title, able, chosen, onchoose, id }: Props = $props();
let box = $state<HTMLInputElement>();
const every = $derived(able.length > 0 && able.every((code) => chosen.includes(code)));

$effect(() => {
  if (box) box.indeterminate = !every && chosen.length > 0;
});
</script>

{#if able.length > 1}
  <label class="check-all">
    <input
      bind:this={box}
      type="checkbox"
      checked={every}
      onchange={(e) => onchoose(e.currentTarget.checked ? able : [])}
    />
    <span><span {id}>{title}</span><span class="visually-hidden"> ({t('common.checkAll')})</span></span>
  </label>
{:else}
  <span class="check-all" {id}>{title}</span>
{/if}
