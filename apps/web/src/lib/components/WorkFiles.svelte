<script lang="ts">
import { setContext } from 'svelte';
import DocumentView from '#lib/components/DocumentView.svelte';
import ExternalLink from '#lib/components/ExternalLink.svelte';
import TextWithImages from '#lib/components/TextWithImages.svelte';
import { t } from '#lib/i18n/t.ts';
import type { ViewedFile } from '#lib/server/downloads/view.ts';
import { imageMark, WORK_IMAGES, type WorkImages } from '#lib/work-images.ts';

/** `path`: donde se sirven las fotos y los PDF de este trabajo. */
let { files, path }: { files: ViewedFile[]; path: string } = $props();
setContext<WorkImages>(WORK_IMAGES, {
  get names() {
    return files.filter((f) => f.kind === 'image').map((f) => f.name);
  },
  get path() {
    return path;
  },
});
const written = $derived(JSON.stringify(files));
/** Las que ya se ven en su documento no se repiten debajo. */
const shown = $derived(files.filter((f) => f.kind !== 'image' || !written.includes(imageMark(f.name))));
</script>

{#each shown as file (file.name)}
  {@const href = `${path}/${file.name}`}
  <section class="work" aria-labelledby={file.name}>
    <h2 id={file.name}>{file.name}</h2>
    {#if file.kind === 'document'}
      <DocumentView blocks={file.blocks} />
    {:else if file.kind === 'text'}
      <p class="plain-text"><TextWithImages text={file.text} /></p>
    {:else if file.kind === 'image'}
      <img src={href} alt={t('viewer.image', { file: file.name })} />
    {:else if file.kind === 'pdf'}
      <p><ExternalLink {href}>{t('viewer.pdf')}</ExternalLink></p>
    {:else}
      <p>{t('viewer.missing')}</p>
    {/if}
    {#if 'cut' in file && file.cut}<p class="notice">{t('viewer.cut')}</p>{/if}
  </section>
{/each}
