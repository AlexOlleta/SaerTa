<script lang="ts">
import type { Block, Inline } from '@saerta/files';
import ExternalLink from '#lib/components/ExternalLink.svelte';
import TextWithImages from '#lib/components/TextWithImages.svelte';

// Un trabajo con su formato. Sin {@html}: el texto lo escribe el alumnado.
let { blocks }: { blocks: Block[] } = $props();
</script>

{#snippet inline(items: Inline[])}
  {#each items as item, index (index)}{#if item.kind === 'text'}<TextWithImages text={item.text} />{:else if item.kind === 'code'}<code
        >{item.text}</code
      >{:else if item.kind === 'break'}<br />{:else if item.kind === 'link'}<ExternalLink href={item.href}
        >{@render inline(item.children)}</ExternalLink
      >{:else}<svelte:element this={item.kind}>{@render inline(item.children)}</svelte:element>{/if}{/each}
{/snippet}

{#snippet block(items: Block[])}
  {#each items as item, index (index)}
    {#if item.kind === 'heading'}
      <!-- La página ya usa el 1 y el 2. -->
      <svelte:element this={`h${Math.min(item.level + 2, 6)}`}>{@render inline(item.children)}</svelte:element>
    {:else if item.kind === 'paragraph'}
      <p>{@render inline(item.children)}</p>
    {:else if item.kind === 'list'}
      {#if item.ordered}
        <ol start={item.start}>{@render entries(item.items)}</ol>
      {:else}
        <ul>{@render entries(item.items)}</ul>
      {/if}
    {:else if item.kind === 'table'}
      <table>
        <thead>
          <tr>{#each item.header as cell, i (i)}<th scope="col">{@render inline(cell)}</th>{/each}</tr>
        </thead>
        <tbody>
          {#each item.rows as row, r (r)}
            <tr>{#each row as cell, i (i)}<td>{@render inline(cell)}</td>{/each}</tr>
          {/each}
        </tbody>
      </table>
    {:else if item.kind === 'code'}
      <p class="plain-text"><code>{item.text}</code></p>
    {:else if item.kind === 'quote'}
      <blockquote>{@render block(item.children)}</blockquote>
    {:else}
      <hr />
    {/if}
  {/each}
{/snippet}

{#snippet entries(items: Block[][])}
  {#each items as item, index (index)}<li>{@render block(item)}</li>{/each}
{/snippet}

<div class="document">{@render block(blocks)}</div>
