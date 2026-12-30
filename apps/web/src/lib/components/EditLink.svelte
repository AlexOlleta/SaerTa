<script lang="ts">
import EditIcon from '#lib/components/EditIcon.svelte';
import Tip from '#lib/components/Tip.svelte';

// Lápiz que lleva a cambiar algo dentro de la app.
let { href, label }: { href: string; label: string } = $props();
</script>

<Tip text={label}>
  <a class="icon-link" {href} aria-label={label}>
    <EditIcon />
  </a>
</Tip>
