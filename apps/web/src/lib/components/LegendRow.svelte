<script lang="ts">
import type { Snippet } from 'svelte';

/** Una línea de una leyenda: lo que se ve en la pantalla y qué significa. */
let { text, children }: { text: string; children: Snippet } = $props();
</script>

<div>
  <dt>{@render children()}</dt>
  <dd>{text}</dd>
</div>
