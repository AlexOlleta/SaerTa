<script lang="ts">
import type { Snippet } from 'svelte';
import { navigating } from '$app/state';

// Enlace con aspecto de botón. La página de destino lee de Classroom: mientras llega, se ve que está en ello.
let { href, secondary = false, children }: { href: string; secondary?: boolean; children: Snippet } = $props();
const busy = $derived(navigating.to && navigating.to.url.pathname + navigating.to.url.search === href);
</script>

<a class="button" class:secondary {href} aria-busy={busy ? 'true' : undefined} data-sveltekit-preload-data="tap">
  {#if busy}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children()}
</a>
