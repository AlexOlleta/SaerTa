<script lang="ts">
import ContentMark from '#lib/components/ContentMark.svelte';
import LegendRow from '#lib/components/LegendRow.svelte';
import StatusTag from '#lib/components/StatusTag.svelte';
import { t } from '#lib/i18n/t.ts';
import { commentLegend, entries, matchLegend, phaseLegend, placedLegend } from '#lib/legends.ts';
import { commentTones, matchTones } from '#lib/tone.ts';

// Leyendas de «Publicar en Classroom» y de los comentarios.
</script>

<h3>{t('help.publish')}</h3>
<p>{t('help.publish.intro')}</p>
<dl class="legend">
  {#each entries(phaseLegend) as [phase, text] (phase)}
    <!-- «(n)»: en la pantalla va cuántos hay. -->
    <LegendRow text={t(text)}>{t(`phase.${phase}`, { count: 'n' })}</LegendRow>
  {/each}
</dl>
<p>{t('help.placed.intro')}</p>
<dl class="legend">
  {#each entries(placedLegend) as [placed, text] (placed)}
    <LegendRow text={t(text)}><span class="swatch swatch-{placed}"></span>{t(`help.placed.${placed}`)}</LegendRow>
  {/each}
</dl>
<p>{t('help.marks.intro')}</p>
<dl class="legend">
  <LegendRow text={t('help.mark.rubric.text')}>
    <ContentMark kind="rubric" has /><ContentMark kind="rubric" has={false} />{t('help.mark.rubric')}
  </LegendRow>
  <LegendRow text={t('help.mark.grade.text')}>
    <ContentMark kind="grade" grade={8} /><ContentMark kind="grade" grade={null} />{t('help.mark.grade')}
  </LegendRow>
  <LegendRow text={t('help.mark.comment.text')}>
    <ContentMark kind="comment" has /><ContentMark kind="comment" has={false} />{t('help.mark.comment')}
  </LegendRow>
</dl>
<p>{t('help.tags.intro')}</p>
<dl class="legend">
  {#each entries(matchLegend) as [match, text] (match)}
    <LegendRow text={t(text)}><StatusTag tone={matchTones[match]}>{t(`handover.match.${match}`)}</StatusTag></LegendRow>
  {/each}
  <LegendRow text={t('help.scheduled.text')}><span class="card-tag">{t('handover.scheduled')}</span></LegendRow>
</dl>

<h3>{t('help.comments')}</h3>
<dl class="legend">
  {#each entries(commentLegend) as [state, text] (state)}
    <LegendRow text={t(text)}>
      <StatusTag tone={commentTones[state]}>{t(`submissions.comment.${state}`)}</StatusTag>
    </LegendRow>
  {/each}
</dl>
