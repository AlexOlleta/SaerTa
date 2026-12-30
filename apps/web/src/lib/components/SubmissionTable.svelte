<script lang="ts">
import type { DeliveryState, Punctuality, Resource, RubricResult, ShownComment } from '@saerta/domain';
import CommentCell from '#lib/components/CommentCell.svelte';
import DeliveryBadge from '#lib/components/DeliveryBadge.svelte';
import ExternalLink from '#lib/components/ExternalLink.svelte';
import ResourceList from '#lib/components/ResourceList.svelte';
import { formatNumber } from '#lib/format.ts';
import { t } from '#lib/i18n/t.ts';

interface Row {
  id: string;
  name: string | null;
  state: DeliveryState;
  reclaimed: boolean;
  punctuality: Punctuality;
  link: string | null;
  attachments: Resource[];
  answer: string | null;
  grade: number | null;
  draft: boolean;
  rubric: RubricResult[];
  comment: ShownComment | null;
}
/** `comments`: si hay alguno en la tarea, aunque el filtro lo esconda; así la tabla no cambia al filtrar. */
let { submissions, comments }: { submissions: Row[]; comments: boolean } = $props();
</script>

<!-- En pantallas estrechas se desplaza en horizontal; con tabindex, también con el teclado. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="table-scroll" role="region" aria-labelledby="entregas" tabindex="0">
  <table>
    <thead>
      <tr>
        <th scope="col">{t('submissions.student')}</th>
        <th scope="col">{t('submissions.status')}</th>
        <th scope="col">{t('submissions.work')}</th>
        <th scope="col">{t('submissions.grade')}</th>
        {#if comments}<th scope="col">{t('submissions.comment')}</th>{/if}
      </tr>
    </thead>
    <tbody>
      {#each submissions as row (row.id)}
        {@const name = row.name || t('submissions.formerStudent')}
        <tr>
          <th scope="row">
            {#if row.link}<ExternalLink href={row.link}>{name}</ExternalLink>{:else}{name}{/if}
          </th>
          <td>
            <DeliveryBadge state={row.state} reclaimed={row.reclaimed} punctuality={row.punctuality} />
          </td>
          <td>
            {#if row.attachments.length > 0}<ResourceList resources={row.attachments} compact />{/if}
            {#if row.answer}<p class="answer">{row.answer}</p>{/if}
            {#if row.attachments.length === 0 && !row.answer}<span class="muted">{t('submissions.nothing')}</span>{/if}
          </td>
          <td>
            {#if row.grade !== null}
              {formatNumber(row.grade)}
              {#if row.draft}<span class="muted">{t('submissions.draft')}</span>{/if}
            {/if}
            {#if row.rubric.length > 0}
              <details>
                <summary>{t('submissions.rubric')}<span class="visually-hidden">: {name}</span></summary>
                <ul>
                  {#each row.rubric as result, index (index)}
                    <li>
                      {result.criterion}: {[
                        result.level,
                        result.points === null ? null : t('rubric.points', { points: formatNumber(result.points) }),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </li>
                  {/each}
                </ul>
              </details>
            {/if}
          </td>
          {#if comments}
            <td class="comment">
              {#if row.comment}
                <CommentCell comment={row.comment} />
              {/if}
            </td>
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
