<script lang="ts">
import type { DownloadNote, Punctuality } from '@saerta/domain';
import CheckAll from '#lib/components/CheckAll.svelte';
import CorrectionState from '#lib/components/CorrectionState.svelte';
import NoteText from '#lib/components/NoteText.svelte';
import PunctualityBadge from '#lib/components/PunctualityBadge.svelte';
import StatusTag from '#lib/components/StatusTag.svelte';
import { t } from '#lib/i18n/t.ts';

interface Work {
  code: string;
  notes: DownloadNote[];
  reviewed: DownloadNote[];
  punctuality: Punctuality;
  /** `upload`: no cabe en el texto para la IA y se sube aparte. */
  files: { name: string; upload: boolean }[];
  state: 'pending' | 'proposed' | 'validated';
  grade: number | null;
  canPrepare: boolean;
  selected: boolean;
  resubmitted: boolean;
}
let { works, path }: { works: Work[]; path: string } = $props();
const able = $derived(works.filter((w) => w.canPrepare).map((w) => w.code));
// Como texto, para que lo marcado a mano siga igual mientras no cambie la sugerencia.
const suggested = $derived(works.flatMap((w) => (w.selected ? [w.code] : [])).join(' '));
let chosen = $derived(suggested ? suggested.split(' ') : []);
const uploads = $derived(
  works.filter((w) => chosen.includes(w.code)).reduce((sum, w) => sum + w.files.filter((f) => f.upload).length, 0),
);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="table-scroll" role="region" aria-labelledby="trabajos" tabindex="0">
  <table>
    <thead>
      <tr>
        <th scope="col">
          <CheckAll title={t('download.code')} {able} {chosen} onchoose={(codes) => (chosen = codes)} />
        </th>
        <th scope="col">{t('correction.delivery')}</th>
        <th scope="col">{t('download.files')}</th>
        <th scope="col">{t('correction.state')}</th>
        <th scope="col">{t('download.notes')}</th>
      </tr>
    </thead>
    <tbody>
      {#each works as work (work.code)}
        <tr>
          <th scope="row" class="nowrap">
            {#if work.canPrepare}
              <label class="level">
                <input type="checkbox" name="trabajo" value={work.code} bind:group={chosen} />
                {work.code}
              </label>
            {:else}
              <span class="level unable">{work.code}</span>
            {/if}
          </th>
          <td><PunctualityBadge punctuality={work.punctuality} /></td>
          <td>
            {#each work.files as { name, upload } (name)}
              <div class="nowrap">
                {name}
                {#if !upload}<span class="muted">({t('correction.inText')})</span>{/if}
              </div>
            {:else}
              <span class="muted">{t('download.noFile')}</span>
            {/each}
          </td>
          <td>
            <CorrectionState state={work.state} grade={work.grade} />
            <br />
            <a href="{path}/{work.code}">{t('correction.review')}<span class="visually-hidden"> {work.code}</span></a>
          </td>
          <td>
            {#if work.notes.length > 0 || work.resubmitted}
              <ul>
                {#if work.resubmitted}<li><StatusTag tone="wrong">{t('correction.resubmittedTag')}</StatusTag></li>{/if}
                {#each work.notes as note (note)}<li><NoteText {note} reviewed={work.reviewed.includes(note)} /></li>{/each}
              </ul>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
<p role="status">{t('correction.toUpload', { works: chosen.length, count: uploads })}</p>
