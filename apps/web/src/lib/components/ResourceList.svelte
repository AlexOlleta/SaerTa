<script lang="ts">
import { type Resource, shortLabels } from '@saerta/domain';
import ExternalLink from '#lib/components/ExternalLink.svelte';
import { t } from '#lib/i18n/t.ts';

/** `compact`: en pantallas estrechas, solo el formato. El nombre sigue ahí para los lectores de pantalla. */
let { resources, compact = false }: { resources: Resource[]; compact?: boolean } = $props();
const labels = $derived(compact ? shortLabels(resources) : []);
</script>

{#snippet name(title: string, index: number)}
  {@const label = labels[index]}
  {#if label}
    <span class="short-name">{[label.extension ?? t(`resource.short.${label.kind}`), label.number].filter(Boolean).join(' ')}</span>
    <span class="full-name">{title}</span>
  {:else}
    {title}
  {/if}
{/snippet}

<ul class="resources" class:compact>
  {#each resources as resource, index (index)}
    {@const title = resource.title || t(`resource.${resource.kind}`)}
    <li>
      {#if resource.link}<ExternalLink href={resource.link}>{@render name(title, index)}</ExternalLink>{:else}{@render name(title, index)}{/if}
    </li>
  {/each}
</ul>
