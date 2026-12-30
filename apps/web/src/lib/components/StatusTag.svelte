<script lang="ts">
import type { Snippet } from 'svelte';
import StateIcon from '#lib/components/StateIcon.svelte';
import type { Tone } from '#lib/tone.ts';

let { tone, children }: { tone: Tone; children: Snippet } = $props();
</script>

<span class="state state-{tone}"><StateIcon name={tone} /><span>{@render children()}</span></span>
