<script lang="ts">
import type { DownloadNote } from '@saerta/domain';
import { t } from '#lib/i18n/t.ts';
import type { SubmitFunction } from '$app/forms';
import { applyAction, enhance } from '$app/forms';
import { invalidateAll } from '$app/navigation';

// Un aviso que el docente confirma: se tacha al marcarlo (con CSS, sin esperar al servidor).
interface Props {
  code: string;
  note: DownloadNote;
  reviewed: boolean;
  /** Empieza (1) o termina (-1) de guardarse. */
  onsaving: (change: 1 | -1) => void;
}
let { code, note, reviewed, onsaving }: Props = $props();
let box = $state<HTMLInputElement>();
let busy = $state(false);
let failure = $state<'ocupada' | 'aviso' | null>(null);

const submit: SubmitFunction = () => {
  busy = true;
  onsaving(1);
  failure = null;
  return async ({ result }) => {
    try {
      // Sin `update`, que quitaría el foco de la casilla.
      if (result.type === 'success') await invalidateAll();
      else if (result.type === 'redirect') await applyAction(result);
      else {
        failure = result.type === 'failure' && result.data?.['failure'] === 'ocupada' ? 'ocupada' : 'aviso';
        if (box) box.checked = reviewed;
      }
    } finally {
      busy = false;
      onsaving(-1);
    }
  };
};
</script>

<form method="POST" action="?/revisar" use:enhance={submit}>
  <input type="hidden" name="trabajo" value={code} />
  <input type="hidden" name="aviso" value={note} />
  <label class="note-check">
    <input
      bind:this={box}
      type="checkbox"
      name="revisado"
      value="si"
      checked={reviewed}
      onclick={(e) => busy && e.preventDefault()}
      onchange={(e) => e.currentTarget.form?.requestSubmit()}
    />
    <span><span class="visually-hidden">{t('download.reviewNote', { code })} </span>{t(`download.note.${note}`)}</span>
  </label>
  <noscript><button class="secondary small">{t('download.saveNote')}</button></noscript>
</form>
{#if failure}<p class="notice" role="alert">{t(`download.error.${failure}`)}</p>{/if}
