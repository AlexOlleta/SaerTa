<script lang="ts">
import type { DeliveryState, Punctuality } from '@saerta/domain';
import type { Tone } from '#lib/tone.ts';

// El símbolo de cada etiqueta: el color nunca va solo.
let { name }: { name: DeliveryState | Punctuality['status'] | 'reclaimed' | Tone } = $props();
</script>

<svg
  width="16"
  height="16"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'assigned' || name === 'todo'}
    <circle cx="12" cy="12" r="9" stroke-dasharray="3.6 3.47" />
  {:else if name === 'missing' || name === 'wrong'}
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5M12 16.2v.01" />
  {:else if name === 'turnedIn' || name === 'onTime' || name === 'done'}
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  {:else if name === 'returned'}
    <path d="M2 12.5L6.5 17l9-9.5M11.5 16l1 1 9-9.5" />
  {:else if name === 'late'}
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  {:else if name === 'look'}
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.5" />
  {:else if name === 'noDueDate'}
    <path d="M4 6.5h16V20H4zM4 11h16M8.5 3.5v5M15.5 3.5v5" />
  {:else}
    <path d="M9 13.5l-4-4 4-4M5 9.5h10a4.5 4.5 0 0 1 0 9h-2" />
  {/if}
</svg>
