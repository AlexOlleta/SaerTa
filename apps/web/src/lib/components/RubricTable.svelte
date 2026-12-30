<script lang="ts">
import type { Rubric } from '@saerta/domain';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';

let { rubric }: { rubric: Rubric } = $props();
</script>

{#each rubric.criteria as criterion (criterion.id)}
  <section class="criterion">
    <h3>{criterion.title}</h3>
    {#if criterion.description}<p class="muted">{criterion.description}</p>{/if}
    <ul>
      {#each criterion.levels as level (level.id)}
        <li>
          <strong>
            {level.title}
            {#if level.points !== null}({t('rubric.points', { points: formatNumber(level.points) })}){/if}
          </strong>
          {#if level.description}<span>{level.description}</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/each}
