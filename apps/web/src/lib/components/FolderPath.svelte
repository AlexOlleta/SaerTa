<script lang="ts">
import CopyButton from '#lib/components/CopyButton.svelte';
import { t } from '#lib/i18n/t.ts';

/** Dónde están los ficheros, con un botón para copiar la ruta. */
let { folder }: { folder: string } = $props();
</script>

<p>{t('download.folder')} <code>{folder}</code> <CopyButton text={folder} label={t('download.path')} /></p>
