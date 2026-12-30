<script lang="ts">
import type { CorrectionProgress, CorrectionStepId } from '@saerta/domain';
import { STEP_PATHS } from '#lib/correction-steps.ts';
import { t } from '#lib/i18n/t.ts';

// Los pasos de la corrección: cada rectángulo se llena según lo hecho y lleva a su página si ya se puede entrar.
let { progress, task, here }: { progress: CorrectionProgress; task: string; here: CorrectionStepId } = $props();
</script>

<nav class="steps" aria-label={t('steps.label')} data-sveltekit-preload-data="tap">
  <ol>
    {#each progress.steps as { id, done, total, open }, index (id)}
      {@const full = total > 0 && done === total}
      {@const skipped = id === 'download' && !open}
      <li class:full class:here={id === here}>
        <!-- Con atributos y no con `style`: la CSP no deja estilos en línea. -->
        <svg class="fill" viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <rect width={total > 0 ? (100 * done) / total : 0} height="1" />
        </svg>
        <svelte:element
          this={open || id === here ? 'a' : 'span'}
          class="step"
          href={open || id === here ? `${task}/${STEP_PATHS[id]}` : undefined}
          aria-current={id === here ? 'step' : undefined}
        >
          <span class="step-name"><span aria-hidden="true">{full ? '✓' : `${index + 1}.`}</span> {t(`steps.${id}`)}</span>
          <span class="step-count">
            {#if skipped}{t('steps.skipped')}{:else if total > 0}{t('steps.count', { done, total })}{:else}{t('steps.waiting')}{/if}
          </span>
        </svelte:element>
      </li>
    {/each}
  </ol>
</nav>
