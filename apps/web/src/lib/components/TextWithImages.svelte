<script lang="ts">
import { getContext } from 'svelte';
import { t } from '#lib/i18n/t.ts';
import { splitImages, WORK_IMAGES, type WorkImages } from '#lib/work-images.ts';

// Texto de un trabajo con sus imágenes en el sitio que tenían. Solo las que son de ese trabajo.
let { text }: { text: string } = $props();
const images = getContext<WorkImages | undefined>(WORK_IMAGES);
</script>

{#each splitImages(text, images?.names ?? []) as part, index (index)}{#if part.image}<img
      src="{images?.path}/{part.image}"
      alt={t('viewer.image', { file: part.image })}
    />{:else}{part.text}{/if}{/each}
