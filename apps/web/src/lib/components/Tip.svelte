<script lang="ts">
import type { Snippet } from 'svelte';

// Texto que se ve al pasar el ratón o al llegar con el teclado. Se puede pasar el ratón por encima y se
// cierra con Escape (WCAG 1.4.13); vuelve al salir. Con `id`, quien lo usa lo toma con `aria-describedby`;
// sin él, repite el nombre del elemento y no se lee dos veces.
let { text, id, children }: { text: string; id?: string; children: Snippet } = $props();
let dismissed = $state(false);
const reset = () => {
  dismissed = false;
};
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') dismissed = true;
  }}
/>
<span class="tip" class:dismissed onmouseleave={reset} onfocusout={reset} role="presentation">
  {@render children()}
  <span class="tip-text" role={id ? 'tooltip' : undefined} {id} aria-hidden={id ? undefined : 'true'}>{text}</span>
</span>
