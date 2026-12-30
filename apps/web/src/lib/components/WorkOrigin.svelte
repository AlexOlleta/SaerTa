<script lang="ts">
import type { DownloadNote, Resource } from '@saerta/domain';
import ClassroomLink from '#lib/components/ClassroomLink.svelte';
import NoteText from '#lib/components/NoteText.svelte';
import ResourceList from '#lib/components/ResourceList.svelte';
import { t } from '#lib/i18n/t.ts';

interface Props {
  code: string;
  name: string | null;
  link: string | null;
  originals: Resource[];
  notes: DownloadNote[];
  reviewed: DownloadNote[];
}
let { code, name, link, originals, notes, reviewed }: Props = $props();
</script>

{#if notes.length > 0}
  <ul class="notice viewer-notes">
    {#each notes as note (note)}<li><NoteText {note} reviewed={reviewed.includes(note)} /></li>{/each}
  </ul>
{/if}

<!-- Se vuelve a plegar al cambiar de trabajo. -->
{#key code}
  <details>
    <summary>{t('viewer.original')}</summary>
    <p>
      {name || t('submissions.formerStudent')}
      {#if link}<ClassroomLink href={link} />{/if}
    </p>
    {#if originals.length > 0}<ResourceList resources={originals} />{/if}
  </details>
{/key}
