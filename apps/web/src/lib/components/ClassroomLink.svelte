<script lang="ts">
import IconLink from '#lib/components/IconLink.svelte';
import { t } from '#lib/i18n/t.ts';

let { href, label = t('common.openInClassroom') }: { href: string; label?: string } = $props();
</script>

<IconLink {href} {label}><img src="/classroom.svg" alt="" width="24" height="24" /></IconLink>
