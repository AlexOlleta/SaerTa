<script lang="ts">
import type { Snippet } from 'svelte';
import type { Action } from '#lib/action.ts';
import ActionIcon from '#lib/components/ActionIcon.svelte';
import { navigating } from '$app/state';

// Enlace con aspecto de botón. La página de destino lee de Classroom: mientras llega, se ve que está en ello.
interface Props {
  href: string;
  secondary?: boolean;
  icon?: Action;
  children: Snippet;
}
let { href, secondary = false, icon, children }: Props = $props();
const busy = $derived(navigating.to && navigating.to.url.pathname + navigating.to.url.search === href);
</script>

<a class="button" class:secondary {href} aria-busy={busy ? 'true' : undefined} data-sveltekit-preload-data="tap">
  {#if busy}<span class="spinner" aria-hidden="true"></span>{:else if icon}<ActionIcon name={icon} light={secondary} />{/if}{@render children()}
</a>
