<script lang="ts">
import { type Action, shapes, strokes } from '#lib/action.ts';
import DriveIcon from '#lib/components/DriveIcon.svelte';

// El icono que va delante del texto de un botón. Decorativo: lo que hace el botón lo dice su texto.
interface Props {
  name: Action;
  /** El botón es claro: el logo de Drive puede llevar sus colores. */
  light?: boolean;
}
let { name, light = false }: Props = $props();
</script>

<span class="action-icon">
  {#if name === 'drive'}
    <DriveIcon size={18} plain={!light} />
  {:else if name === 'classroom'}
    <img src="/classroom.svg" alt="" width="18" height="18" />
  {:else}
    <svg class="line-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {#if name === 'send' || name === 'stop'}
        <path fill="currentColor" d={shapes[name]} />
      {:else}
        <path d={strokes[name]} />
      {/if}
    </svg>
  {/if}
</span>
