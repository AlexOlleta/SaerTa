<script lang="ts">
import ActionIcon from '#lib/components/ActionIcon.svelte';
import FolderPath from '#lib/components/FolderPath.svelte';
import { t } from '#lib/i18n/t.ts';

interface Props {
  prompt: string;
  attachments: string[];
  /** Carpeta de este ordenador donde están los adjuntos que se suben aparte. */
  folder: string | null;
}
let { prompt, attachments, folder }: Props = $props();
let box = $state<HTMLTextAreaElement>();
let result = $state<'copied' | 'copyFailed' | null>(null);

$effect(() => {
  // Otro texto: lo de "copiado" ya no vale.
  prompt;
  result = null;
});

async function copy() {
  try {
    await navigator.clipboard.writeText(prompt);
    result = 'copied';
  } catch {
    box?.select();
    result = 'copyFailed';
  }
}
</script>

{#if attachments.length > 0}
  <div class="notice">
    <p>{t('correction.attach', { count: attachments.length })}</p>
    <ul>
      {#each attachments as name (name)}<li>{name}</li>{/each}
    </ul>
    {#if folder}<FolderPath {folder} />{/if}
  </div>
{/if}
<label class="field">
  {t('correction.prompt')}
  <textarea bind:this={box} rows="10" readonly spellcheck="false" value={prompt}></textarea>
</label>
<button type="button" onclick={copy}><ActionIcon name="copy" />{t('correction.copy')}</button>
<span role="status">{#if result}{t(`correction.${result}`)}{/if}</span>
