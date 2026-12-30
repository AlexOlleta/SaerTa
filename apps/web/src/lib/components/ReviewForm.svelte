<script lang="ts">
import type { Proposal, Punctuality, Rubric, Validation } from '@saerta/domain';
import { convertGrade, criterionMax, readPoints, rubricGrade } from '@saerta/domain/grade';
import { untrack } from 'svelte';
import { busyForm } from '#lib/busy-form.svelte.ts';
import BusyButton from '#lib/components/BusyButton.svelte';
import CommentField from '#lib/components/CommentField.svelte';
import PunctualityBadge from '#lib/components/PunctualityBadge.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import type { ValidateFailure } from '#lib/server/correction/review.ts';
import { enhance } from '$app/forms';

interface Props {
  rubric: Rubric | null;
  /** `null`: la rúbrica no lleva puntos. */
  rubricPoints: number | null;
  /** `null`: la tarea no lleva nota. */
  maxPoints: number | null;
  punctuality: Punctuality;
  code: string;
  /** Nombre de pila; `null` si ya no está en la clase. */
  given: string | null;
  proposal: Proposal | null;
  validation: (Omit<Validation, 'at'> & { at: string | null }) | null;
  failure: ValidateFailure | null;
}
let { rubric, rubricPoints, maxPoints, punctuality, code, given, proposal, validation, failure }: Props = $props();

const validating = busyForm();
const typed = (value: number) => formatNumber(value).replace('.', '');
// Lo validado, si lo hay; si no, lo que propone la IA. La página crea otro formulario al cambiar de trabajo.
const start = untrack(() => ({
  levels: (validation?.levels ?? proposal?.criteria ?? []).map((c) => [c.criterionId, c.levelId] as const),
  comment: validation?.comment ?? proposal?.comment ?? '',
  points: (validation?.levels ?? [])
    .filter((l) => l.manualPoints && l.points !== null)
    .map((l) => [l.criterionId, typed(l.points ?? 0)] as const),
  grade: validation?.manualGrade && validation.grade !== null ? typed(validation.grade) : '',
}));
let comment = $state(start.comment);
let chosen = $state<Record<string, string | null>>(Object.fromEntries(start.levels));
let exact = $state<Record<string, string>>(Object.fromEntries(start.points));
const exactPoints = $derived(
  Object.fromEntries((rubric?.criteria ?? []).map((c) => [c.id, readPoints(exact[c.id] ?? '', criterionMax(c))])),
);
const wrong = $derived(Object.values(exactPoints).includes(undefined));
const scored = $derived(rubric !== null && rubricPoints !== null && maxPoints !== null);
const sum = $derived(rubric && !wrong ? rubricGrade(rubric, chosen, exactPoints) : null);
const computed = $derived(
  sum !== null && rubricPoints !== null && maxPoints !== null ? convertGrade(sum, rubricPoints, maxPoints) : null,
);
const proposalOf = (criterionId: string) => proposal?.criteria.find((c) => c.criterionId === criterionId);
const marked = $derived((rubric?.criteria ?? []).filter((c) => chosen[c.id] || exact[c.id]));
/** Un botón de opción no se quita pulsándolo otra vez: hace falta otro control. */
function unmark(...ids: string[]) {
  for (const id of ids) {
    chosen[id] = null;
    exact[id] = '';
  }
}
/** El botón desaparece al pulsarlo: el foco se queda en su criterio. */
function unmarkOne(event: MouseEvent & { currentTarget: HTMLButtonElement }, id: string) {
  event.currentTarget.closest('fieldset')?.querySelector('input')?.focus();
  unmark(id);
}
</script>

{#if validation}
  <p><strong>{t('review.validatedAt', { date: validation.at ?? '' })}</strong></p>
{:else}
  <p class="muted">{t(proposal ? 'review.proposed' : 'review.noProposal')}</p>
{/if}
{#if proposal?.warning}<p class="notice">{t('review.warning', { text: proposal.warning })}</p>{/if}
<p>{t('correction.delivery')}: <PunctualityBadge {punctuality} /></p>

<form method="POST" action="?/validar" use:enhance={validating.submit}>
  {#if rubric}
    <button
      type="button"
      class="secondary small"
      disabled={marked.length === 0}
      onclick={() => unmark(...marked.map((c) => c.id))}
    >
      {t('review.unmarkAll')}
    </button>
  {/if}
  {#each rubric?.criteria ?? [] as criterion (criterion.id)}
    {@const said = proposalOf(criterion.id)}
    {@const max = criterionMax(criterion)}
    <fieldset>
      <legend>{criterion.title}</legend>
      {#if criterion.description}<p class="muted">{criterion.description}</p>{/if}
      {#each criterion.levels as level (level.id)}
        <label class="level">
          <!-- Al elegir otro nivel se quitan los puntos exactos: eran de la elección anterior. -->
          <input
            type="radio"
            name="nivel-{criterion.id}"
            value={level.id}
            bind:group={chosen[criterion.id]}
            onchange={() => (exact[criterion.id] = '')}
          />
          <span>
            <strong>{level.title}</strong>
            {#if level.points !== null}({t('rubric.points', { points: formatNumber(level.points) })}){/if}
            {#if said?.levelId === level.id}<span class="badge">{t('review.proposedLevel')}</span>{/if}
            {#if level.description}<br />{level.description}{/if}
          </span>
        </label>
      {/each}
      <div class="exact-row">
      {#if max !== null}
        <label class="exact">
          {t('review.exactPoints')}
          <input
            type="text"
            name="puntos-{criterion.id}"
            inputmode="decimal"
            autocomplete="off"
            bind:value={exact[criterion.id]}
            aria-invalid={exactPoints[criterion.id] === undefined}
            aria-describedby="maximo-{criterion.id}"
          />
          <span id="maximo-{criterion.id}" class="muted">{t('review.exactRange', { points: formatNumber(max) })}</span>
        </label>
      {/if}
      {#if marked.includes(criterion)}
        <button type="button" class="secondary small" onclick={(event) => unmarkOne(event, criterion.id)}>
          {t('review.unmark')}<span class="visually-hidden"> {criterion.title}</span>
        </button>
      {/if}
      </div>
      {#if said && said.levelId === null}<p class="muted">{t('review.noLevel')}</p>{/if}
      {#if said?.reason}<p class="reason">{t('review.reason', { text: said.reason })}</p>{/if}
    </fieldset>
  {/each}

  <CommentField bind:value={comment} rows={8} name={given} {code} />

  {#if maxPoints !== null}
    {#if scored}
      <p aria-live="polite">
        <strong>
          {#if wrong}
            {t('review.error.points')}
          {:else if computed === null}
            {t('review.computedMissing')}
          {:else}
            {t('review.computed', { grade: formatNumber(computed) })}
            {#if sum !== null && rubricPoints !== null && rubricPoints !== maxPoints}
              {t('review.converted', { sum: formatNumber(sum), points: formatNumber(rubricPoints) })}
            {/if}
          {/if}
        </strong>
      </p>
    {/if}
    <label class="field">
      {t(scored ? 'review.manualGrade' : 'review.grade')}
      <input type="text" name="nota" inputmode="decimal" value={start.grade} aria-describedby="ayuda-nota" />
    </label>
    <p id="ayuda-nota" class="muted">
      {t('review.outOf', { points: formatNumber(maxPoints) })}
      {#if scored}{t('review.manualGradeHelp')}{/if}
    </p>
  {/if}

  {#if failure}
    <p class="notice" role="alert">
      {t(`review.error.${failure}`, { points: maxPoints === null ? '' : formatNumber(maxPoints) })}
    </p>
  {/if}
  <BusyButton busy={validating.busy} icon="validate">{t('review.validate')}</BusyButton>
</form>
