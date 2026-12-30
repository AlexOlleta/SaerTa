<script lang="ts">
import { strokes } from '#lib/action.ts';
import Tip from '#lib/components/Tip.svelte';
import { t } from '#lib/i18n/t.ts';

/** `label` dice qué se copia y de quién: hay varios botones iguales en la página. */
let { text, label }: { text: string; label: string } = $props();
let result = $state<'copied' | 'failed' | null>(null);

$effect(() => {
  // Otro texto: lo de "copiado" ya no vale.
  text;
  result = null;
});

async function copy() {
  try {
    await navigator.clipboard.writeText(text);
    result = 'copied';
  } catch {
    result = 'failed';
  }
}
</script>

<Tip text={t('copy.button')}>
  <button type="button" class="icon-button" onclick={copy} aria-label="{t('copy.button')} {label}">
    <svg viewBox="0 0 24 24" class="line-icon" aria-hidden="true" focusable="false">
      <path d={strokes.copy} />
    </svg>
  </button>
</Tip>
<span aria-live="polite" class="copy-result">{#if result}{t(`copy.${result}`)}{/if}</span>
