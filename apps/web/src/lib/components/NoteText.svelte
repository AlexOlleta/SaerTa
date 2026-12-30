<script lang="ts">
import type { DownloadNote } from '@saerta/domain';
import { t } from '#lib/i18n/t.ts';

// Un aviso de la descarga: tachado si el docente ya lo ha revisado.
let { note, reviewed }: { note: DownloadNote; reviewed: boolean } = $props();
</script>

{#if reviewed}
  <s class="muted">{t(`download.note.${note}`)}</s><span class="visually-hidden"> ({t('download.reviewed')})</span>
{:else}
  {t(`download.note.${note}`)}
{/if}
