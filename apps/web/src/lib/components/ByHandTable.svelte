<script lang="ts">
import type { Punctuality, Resource } from '@saerta/domain';
import { NAME_MARK } from '@saerta/domain/student-name';
import { busyForm } from '#lib/busy-form.svelte.ts';
import BusyButton from '#lib/components/BusyButton.svelte';
import CheckAll from '#lib/components/CheckAll.svelte';
import CommentField from '#lib/components/CommentField.svelte';
import CorrectionState from '#lib/components/CorrectionState.svelte';
import PunctualityBadge from '#lib/components/PunctualityBadge.svelte';
import ResourceList from '#lib/components/ResourceList.svelte';
import StatusTag from '#lib/components/StatusTag.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import type { TogetherResult } from '#lib/server/correction/together.ts';
import { enhance } from '$app/forms';

// Sin trabajo que mirar no hay nada que ocultar: aquí sí va el nombre.
interface Work {
  code: string;
  name: string | null;
  punctuality: Punctuality;
  originals: Resource[];
  answer: string | null;
  state: 'pending' | 'proposed' | 'validated';
  grade: number | null;
  resubmitted: boolean;
}
type Failure = Extract<TogetherResult, { ok: false }>['reason'];
interface Props {
  works: Work[];
  path: string;
  /** `null`: la tarea no lleva nota. */
  maxPoints: number | null;
  saved: { count: number; skipped: number } | null;
  failure: Failure | null;
}
let { works, path, maxPoints, saved, failure }: Props = $props();

const validating = busyForm();
const able = $derived(works.filter((w) => !w.resubmitted).map((w) => w.code));
/** Nadie viene marcado, tampoco después de guardar: lo elige el docente. */
let chosen = $derived.by((): string[] => {
  void works;
  return [];
});
let grade = $state('');
let comment = $state('');
$effect(() => {
  if (!saved) return;
  grade = '';
  comment = '';
});
const nameOf = (work: Work) => work.name || t('submissions.formerStudent');
</script>

<form method="POST" action="?/juntos" use:enhance={validating.submit}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="table-scroll" role="region" aria-labelledby="a-mano" tabindex="0">
    <table>
      <thead>
        <tr>
          <th scope="col">
            <CheckAll title={t('submissions.student')} {able} {chosen} onchoose={(codes) => (chosen = codes)} />
          </th>
          <th scope="col">{t('correction.delivery')}</th>
          <th scope="col">{t('submissions.work')}</th>
          <th scope="col">{t('correction.state')}</th>
        </tr>
      </thead>
      <tbody>
        {#each works as work (work.code)}
          {@const name = nameOf(work)}
          <tr>
            <th scope="row">
              {#if work.resubmitted}
                <span class="level unable">{name}</span>
              {:else}
                <label class="level">
                  <input type="checkbox" name="trabajo" value={work.code} bind:group={chosen} />
                  {name}
                </label>
              {/if}
            </th>
            <td>
              <PunctualityBadge punctuality={work.punctuality} />
              {#if work.resubmitted}<br /><StatusTag tone="wrong">{t('correction.resubmittedTag')}</StatusTag>{/if}
            </td>
            <td>
              {#if work.originals.length > 0}<ResourceList resources={work.originals} compact />{/if}
              {#if work.answer}<p class="answer">{work.answer}</p>{/if}
              {#if work.originals.length === 0 && !work.answer}
                <span class="muted">{t('submissions.nothing')}</span>
              {/if}
            </td>
            <td>
              <CorrectionState state={work.state} grade={work.grade} />
              <br />
              <a href="{path}/{work.code}">{t('correction.byHandOpen')}<span class="visually-hidden"> {name}</span></a>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <!-- Solo se ve con alguien marcado (correccion.css): así funciona también sin JS. -->
  <fieldset class="together">
    <legend>{t('together.title')}</legend>
    <p class="muted">{t('together.help')}</p>
    {#if maxPoints !== null}
      <label class="field">
        {t('together.grade', { points: formatNumber(maxPoints) })}
        <input type="text" name="nota" inputmode="decimal" autocomplete="off" bind:value={grade} />
      </label>
    {/if}
    <CommentField bind:value={comment} rows={3} name={NAME_MARK} help={t('comment.nameEach', { mark: NAME_MARK })} />
    {#if failure}
      <p class="notice" role="alert">
        {#if failure === 'none' || failure === 'empty'}
          {t(`together.error.${failure}`)}
        {:else}
          {t(`review.error.${failure}`, { points: maxPoints === null ? '' : formatNumber(maxPoints) })}
        {/if}
      </p>
    {/if}
    <BusyButton busy={validating.busy} icon="validate">{t('together.validate', { count: chosen.length })}</BusyButton>
  </fieldset>
  <!-- Fuera del cuadro, que se esconde al quedarse sin nadie marcado. -->
  <div role="status">
    {#if saved}
      <p>
        {t('together.saved', { count: saved.count })}
        {#if saved.skipped > 0}{t('together.skipped', { count: saved.skipped })}{/if}
      </p>
    {/if}
  </div>
</form>
