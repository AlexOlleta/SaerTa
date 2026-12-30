<script lang="ts">
import type { Snippet } from 'svelte';
import { t } from '#lib/i18n/t.ts';

// Botón con trabajo detrás. Ocupado usa `aria-disabled` y no `disabled`, que haría perder el foco a quien
// va con teclado: quien lo usa ignora la segunda pulsación (`busyForm` ya lo hace).
interface Props {
  busy: boolean;
  disabled?: boolean;
  secondary?: boolean;
  small?: boolean;
  /** `id` de su formulario, si está fuera de él. */
  form?: string;
  type?: 'submit' | 'button';
  onclick?: () => void;
  children: Snippet;
}
let {
  busy,
  disabled = false,
  secondary = false,
  small = false,
  form,
  type = 'submit',
  onclick,
  children,
}: Props = $props();
</script>

<button {type} {form} class:secondary class:small {disabled} {onclick} aria-disabled={busy ? 'true' : undefined}>
  {#if busy}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children()}
</button>
<span class="visually-hidden" aria-live="polite">{busy ? t('common.working') : ''}</span>
