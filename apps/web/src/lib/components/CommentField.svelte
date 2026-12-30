<script lang="ts">
import { tick } from 'svelte';
import { t } from '#lib/i18n/t.ts';

// El comentario, con un botón que escribe el nombre donde está el cursor (docs/specs/fase-3.md).
interface Props {
  value: string;
  rows: number;
  /** Lo que escribe el botón: el nombre o la marca que lo sustituye. `null`: no se sabe, no hay botón. */
  name: string | null;
  /** Código de este trabajo: la IA puede haberlo escrito en lugar del nombre. */
  code?: string;
  help?: string;
}
let { value = $bindable(), rows, name, code, help }: Props = $props();
const id = $props.id();
let box = $state<HTMLTextAreaElement>();
/** Sin haber entrado en el texto, el nombre va al principio. */
let entered = false;
const LETTER = /[\p{L}\p{N}]/u;

const codeIn = $derived(code !== undefined && value.includes(code));

async function write(text: string, at: number) {
  value = text;
  await tick();
  box?.focus();
  box?.setSelectionRange(at, at);
}
function insert() {
  if (!box || !name) return;
  const [from, to] = entered ? [box.selectionStart, box.selectionEnd] : [0, 0];
  const [before, after] = [value.slice(0, from), value.slice(to)];
  // Pegado a una palabra no se leería.
  const start = `${before}${LETTER.test(before.slice(-1)) ? ' ' : ''}${name}`;
  write(`${start}${LETTER.test(after.slice(0, 1)) ? ' ' : ''}${after}`, start.length);
}
function replaceCode() {
  if (!name || !code) return;
  const text = value.replaceAll(`[${code}]`, () => name).replaceAll(code, () => name);
  write(text, text.length);
}
</script>

<div class="field">
  <label for={id}>{t('review.comment')}</label>
  {#if name}
    <div class="comment-tools">
      <button type="button" class="secondary small" title={t('comment.nameHelp')} onclick={insert}>
        {t('comment.name')}<span class="visually-hidden">: {t('comment.nameHelp')}</span>
      </button>
      {#if codeIn}
        <button type="button" class="secondary small" onclick={replaceCode}>
          {t('comment.replaceCode', { code: code ?? '' })}
        </button>
      {/if}
      {#if help}<span class="muted" id="{id}-ayuda">{help}</span>{/if}
    </div>
  {/if}
  <textarea
    {id}
    name="comentario"
    {rows}
    bind:this={box}
    bind:value
    onfocus={() => (entered = true)}
    aria-describedby={name && help ? `${id}-ayuda` : undefined}
  ></textarea>
</div>
