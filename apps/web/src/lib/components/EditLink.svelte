<script lang="ts">
import Tip from '#lib/components/Tip.svelte';

// Lápiz que lleva a cambiar algo dentro de la app.
let { href, label }: { href: string; label: string } = $props();
</script>

<Tip text={label}>
  <a class="icon-link" {href} aria-label={label}>
    <svg viewBox="0 0 24 24" width="24" height="24" class="line-icon" aria-hidden="true" focusable="false">
      <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z" />
      <path d="M14.5 6l3.5 3.5" />
    </svg>
  </a>
</Tip>
