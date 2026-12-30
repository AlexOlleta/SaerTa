<script lang="ts">
import type { Match, Phase, Placement, Sendable } from '@saerta/domain';
import { busyForm } from '#lib/busy-form.svelte.ts';
import BusyButton from '#lib/components/BusyButton.svelte';
import CopyButton from '#lib/components/CopyButton.svelte';
import StatusTag from '#lib/components/StatusTag.svelte';
import WorkCard, { type Picking } from '#lib/components/WorkCard.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';
import { matchTones } from '#lib/tone.ts';
import { enhance } from '$app/forms';

interface Work {
  code: string;
  name: string | null;
  link: string | null;
  version: string;
  state: 'pending' | 'changed' | 'sent';
  phase: Phase;
  returned: boolean;
  status: Placement;
  sendable: Pick<Sendable, 'comment'>;
  grade: number | null;
  gradeMatch: Match;
  criteria: {
    id: string;
    title: string;
    level: string | null;
    points: number | null;
    manualPoints: boolean;
    match: Match;
  }[];
  rubricChanged: boolean;
  comment: string;
  resubmitted: boolean;
}
interface Props {
  work: Work;
  review: string;
  open: boolean;
  ontoggle: () => void;
  pick?: Picking | undefined;
  tags: string[];
  /** La extensión no lo puede rellenar. */
  byHand: boolean;
}
let { work, review, open, ontoggle, pick, tags, byHand }: Props = $props();
const name = $derived(work.name || t('submissions.formerStudent'));
const put = $derived(work.sendable.comment === 'passed');
const matches = $derived([work.gradeMatch, ...work.criteria.map((c) => c.match)]);
const marking = busyForm();
const settling = busyForm();
</script>

{#snippet check(match: Match)}
  {#if match !== 'none'}<StatusTag tone={matchTones[match]}>{t(`handover.match.${match}`)}<span class="visually-hidden"> {t('handover.match.where')}</span></StatusTag>{/if}
{/snippet}

<WorkCard
  code={work.code}
  {name}
  link={work.link}
  edit="{review}/{work.code}"
  status={work.status}
  rubric={work.criteria.length > 0}
  grade={work.grade}
  comment={work.comment !== ''}
  {open}
  {ontoggle}
  {pick}
  {tags}
>
  {#if work.resubmitted}<p class="notice">{t('correction.resubmitted')}</p>{/if}
  {#if work.state === 'changed'}<p class="notice">{t('handover.changed')}</p>{/if}
  {#if work.rubricChanged}<p class="notice">{t('handover.rubricChanged')}</p>{/if}
  {#if work.returned && matches.some((m) => m === 'different' || m === 'missing')}
    <p class="notice">{t('handover.returnedUnlike')}</p>
  {:else if work.phase === 'draft' && matches.includes('different')}
    <p class="notice">{t('handover.different')}</p>
  {/if}
  {#if byHand}<p class="notice">{t('handover.byHand')}</p>{/if}

  <dl>
    {#each work.criteria as criterion (criterion.id)}
      <dt>{criterion.title}</dt>
      <dd>
        {#if criterion.points !== null}
          <strong>{t('rubric.points', { points: formatNumber(criterion.points) })}</strong>
        {/if}
        {#if criterion.manualPoints}
          {t('handover.exact')}
        {:else if criterion.level}
          {criterion.level}
        {/if}
        {@render check(criterion.match)}
      </dd>
    {/each}
    {#if work.grade !== null}
      <dt>
        {t('handover.grade')}
        <CopyButton text={formatNumber(work.grade)} label={t('handover.gradeOf', { name })} />
      </dt>
      <dd>
        <strong>{formatNumber(work.grade)}</strong>
        {@render check(work.gradeMatch)}
      </dd>
    {/if}
    <dt>
      {t('handover.comment')}
      {#if work.comment}<CopyButton text={work.comment} label={t('handover.commentOf', { name })} />{/if}
    </dt>
    <dd>
      {#if work.comment}
        <p class="comment">{work.comment}</p>
      {:else}
        {t('handover.noComment')}
      {/if}
    </dd>
  </dl>

  {#if work.sendable.comment === 'doubt'}
    <form class="actions" method="POST" action="?/aclarar" use:enhance={settling.submit}>
      <p class="notice">{t('handover.doubt')}</p>
      <input type="hidden" name="trabajo" value={work.code} />
      <button name="salio" value="si" class="secondary">
        {t('handover.doubt.yes')}<span class="visually-hidden"> {name}</span>
      </button>
      <button name="salio" value="no" class="secondary">
        {t('handover.doubt.no')}<span class="visually-hidden"> {name}</span>
      </button>
    </form>
  {/if}
  {#if work.phase === 'done'}<p>{t('handover.sent')}</p>{/if}
  <!-- Lo único que no se puede comprobar en Classroom: si el comentario se ha puesto a mano. -->
  {#if work.sendable.comment === 'ready' || put}
  <form method="POST" action={put ? '?/desmarcar' : '?/marcar'} use:enhance={marking.submit}>
    <input type="hidden" name="trabajo" value={work.code} />
    <input type="hidden" name="version" value={work.version} />
    <BusyButton busy={marking.busy} secondary>
      {t(put ? 'handover.unmark' : 'handover.mark')}<span class="visually-hidden"> {name}</span>
    </BusyButton>
  </form>
  {/if}
</WorkCard>
