<script lang="ts">
import type { Phase, Placement } from '@saerta/domain';
import WorkCard, { type Picking } from '#lib/components/WorkCard.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';

// Una nota que ya está en borrador en Classroom: se mira aquí y se cambia allí.
interface Work {
  code: string;
  name: string | null;
  link: string | null;
  grade: number | null;
  criteria: { id: string; title: string; level: string | null; points: number }[];
  resubmitted: boolean;
  status: Placement;
  phase: Phase;
}
interface Props {
  work: Work;
  open: boolean;
  ontoggle: () => void;
  pick?: Picking | undefined;
  tags: string[];
}
let { work, open, ontoggle, pick, tags }: Props = $props();
const name = $derived(work.name || t('submissions.formerStudent'));
</script>

<WorkCard
  code={work.code}
  {name}
  link={work.link}
  status={work.status}
  rubric={work.criteria.length > 0}
  grade={work.grade}
  comment={false}
  {open}
  {ontoggle}
  {pick}
  {tags}
>
  <p class="muted">{t(work.phase === 'done' ? 'handover.sent' : 'drafts.help')}</p>
  {#if work.resubmitted}<p class="notice">{t('drafts.resubmitted')}</p>{/if}
  <dl>
    {#each work.criteria as criterion (criterion.id)}
      <dt>{criterion.title}</dt>
      <dd>
        <strong>{t('rubric.points', { points: formatNumber(criterion.points) })}</strong>
        {criterion.level ?? ''}
      </dd>
    {/each}
    {#if work.grade !== null}
      <dt>{t('handover.grade')}</dt>
      <dd><strong>{formatNumber(work.grade)}</strong></dd>
    {/if}
  </dl>
</WorkCard>
