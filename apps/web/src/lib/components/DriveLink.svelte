<script lang="ts">
import DriveIcon from '#lib/components/DriveIcon.svelte';
import IconLink from '#lib/components/IconLink.svelte';

let { href, label }: { href: string; label: string } = $props();
</script>

<IconLink {href} {label}><DriveIcon /></IconLink>
