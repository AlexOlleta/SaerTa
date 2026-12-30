<script lang="ts">
import type { Snippet } from 'svelte';
import Tip from '#lib/components/Tip.svelte';
import { t } from '#lib/i18n/t.ts';

// Enlace a otro sitio con solo un icono: se abre en otra pestaña y sin decir de dónde se viene.
let { href, label, children }: { href: string; label: string; children: Snippet } = $props();
</script>

<Tip text={label}>
  <a
    class="icon-link"
    {href}
    target="_blank"
    rel="noopener noreferrer external"
    aria-label="{label}{t('common.newTab')}">{@render children()}</a
  >
</Tip>
