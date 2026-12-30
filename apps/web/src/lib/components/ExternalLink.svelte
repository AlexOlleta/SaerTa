<script lang="ts">
import type { Snippet } from 'svelte';
import { t } from '#lib/i18n/t.ts';

// Enlaces a Classroom, Drive o lo que adjunte el alumnado: pestaña nueva y sin decir de dónde se viene.
let { href, children }: { href: string; children: Snippet } = $props();
</script>

<a {href} target="_blank" rel="noopener noreferrer external"
  >{@render children()}<span class="visually-hidden">{t('common.newTab')}</span></a
>
