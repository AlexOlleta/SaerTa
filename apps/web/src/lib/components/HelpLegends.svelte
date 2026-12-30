<script lang="ts">
import CloudIcon from '#lib/components/CloudIcon.svelte';
import CorrectionState from '#lib/components/CorrectionState.svelte';
import DriveIcon from '#lib/components/DriveIcon.svelte';
import EditIcon from '#lib/components/EditIcon.svelte';
import HelpPublish from '#lib/components/HelpPublish.svelte';
import LateBadge from '#lib/components/LateBadge.svelte';
import LegendRow from '#lib/components/LegendRow.svelte';
import StateIcon from '#lib/components/StateIcon.svelte';
import StatusTag from '#lib/components/StatusTag.svelte';
import { t } from '#lib/i18n/t.ts';
import { correctionLegend, deliveryLegend, entries, punctualityLegend, taskLegend, toneLegend } from '#lib/legends.ts';

// Los símbolos de la app, con los mismos componentes que las pantallas (docs/specs/ayuda.md).
</script>

<h3>{t('help.colors')}</h3>
<p>{t('help.colors.intro')}</p>
<dl class="legend">
  {#each entries(toneLegend) as [tone, text] (tone)}
    <LegendRow text={t(text)}><StatusTag {tone}>{t(`help.tone.${tone}`)}</StatusTag></LegendRow>
  {/each}
</dl>

<h3>{t('help.tasks')}</h3>
<p>{t('help.tasks.intro')}</p>
<dl class="legend">
  {#each entries(taskLegend) as [status, text] (status)}
    <LegendRow text={t(text)}><span class="swatch swatch-{status}"></span>{t(`help.task.${status}`)}</LegendRow>
  {/each}
</dl>

<h3>{t('help.deliveries')}</h3>
<dl class="legend">
  {#each entries(deliveryLegend) as [state, text] (state)}
    <LegendRow text={t(text)}>
      <span class="state state-{state}"><StateIcon name={state} />{t(`submissions.state.${state}`)}</span>
    </LegendRow>
  {/each}
  <LegendRow text={t('help.delivery.reclaimed')}>
    <span class="state state-reclaimed"><StateIcon name="reclaimed" />{t('submissions.reclaimed')}</span>
  </LegendRow>
  <LegendRow text={t('help.delivery.late')}><LateBadge delay={t('help.delivery.lateExample')} /></LegendRow>
  {#each entries(punctualityLegend) as [status, text] (status)}
    <LegendRow text={t(text)}>
      <span class="state state-{status}"><StateIcon name={status} />{t(`punctuality.${status}`)}</span>
    </LegendRow>
  {/each}
  <LegendRow text={t('help.delivery.draft')}>8 <span class="muted">{t('submissions.draft')}</span></LegendRow>
</dl>

<h3>{t('help.icons')}</h3>
<dl class="legend">
  <LegendRow text={t('help.icon.classroom.text')}>
    <img src="/classroom.svg" alt="" width="24" height="24" />{t('help.icon.classroom')}
  </LegendRow>
  <LegendRow text={t('help.icon.drive.text')}><DriveIcon />{t('help.icon.drive')}</LegendRow>
  <LegendRow text={t('help.icon.edit.text')}>
    <span class="legend-link"><EditIcon /></span>{t('help.icon.edit')}
  </LegendRow>
  <LegendRow text={t('help.icon.cloud.text')}><CloudIcon />{t('help.icon.cloud')}</LegendRow>
</dl>

<h3>{t('help.validate')}</h3>
<dl class="legend">
  <LegendRow text={t('help.code.text')}>T01-A07</LegendRow>
  {#each entries(correctionLegend) as [state, text] (state)}
    <LegendRow text={t(text)}><CorrectionState {state} grade={state === 'validated' ? 8 : null} /></LegendRow>
  {/each}
</dl>

<HelpPublish />
