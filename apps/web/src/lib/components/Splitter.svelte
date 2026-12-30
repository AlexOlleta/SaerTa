<script lang="ts">
import { t } from '#lib/i18n/t.ts';

// Barra entre dos columnas: se arrastra o se mueve con las flechas. No se guarda nada.
const MIN = 25;
const MAX = 75;
const STEP = 5;
/** Tanto por ciento de la columna izquierda; `null`, el reparto de siempre. */
let { share = $bindable() }: { share: number | null } = $props();
const now = $derived(share ?? 50);
const clamp = (value: number) => Math.min(MAX, Math.max(MIN, value));

function drag(event: PointerEvent & { currentTarget: HTMLElement }) {
  const bar = event.currentTarget;
  if (!bar.hasPointerCapture(event.pointerId) || !bar.parentElement) return;
  const { left, width } = bar.parentElement.getBoundingClientRect();
  const own = bar.offsetWidth;
  share = clamp(((event.clientX - left - own / 2) / (width - own)) * 100);
}

function press(event: KeyboardEvent) {
  const moves: Record<string, number> = { ArrowLeft: now - STEP, ArrowRight: now + STEP, Home: MIN, End: MAX };
  const next = moves[event.key];
  if (next === undefined) return;
  event.preventDefault();
  share = clamp(next);
}
</script>

<!-- Un separador que se mueve es un control: necesita foco y teclado (patrón "window splitter" de ARIA). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="splitter"
  role="separator"
  aria-orientation="vertical"
  aria-label={t('review.splitter')}
  aria-valuenow={Math.round(now)}
  aria-valuemin={MIN}
  aria-valuemax={MAX}
  title={t('review.splitterHelp')}
  tabindex="0"
  onpointerdown={(event) => event.button === 0 && event.currentTarget.setPointerCapture(event.pointerId)}
  onpointermove={drag}
  onkeydown={press}
  ondblclick={() => (share = null)}
></div>
