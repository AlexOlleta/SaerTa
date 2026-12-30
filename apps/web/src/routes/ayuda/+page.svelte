<script lang="ts">
import HelpLegends from '#lib/components/HelpLegends.svelte';
import { t } from '#lib/i18n/t.ts';

const sections = [
  ['pasos', 'help.steps'],
  ['simbolos', 'help.legends'],
  ['copia', 'help.copy'],
  ['sin-internet', 'help.offline'],
  ['extension', 'help.extension'],
  ['privacidad', 'help.privacy'],
] as const;
const steps = [
  ['help.steps.choose', 'help.steps.choose.text'],
  ['steps.download', 'help.steps.download.text'],
  ['steps.validate', 'help.steps.validate.text'],
  ['steps.publish', 'help.steps.publish.text'],
] as const;
</script>

<svelte:head>
  <title>{t('help.title')} · {t('app.name')}</title>
</svelte:head>

<h1>{t('help.title')}</h1>
<p>{t('help.intro')}</p>
<nav class="help-index" aria-label={t('help.index')}>
  <ul>
    {#each sections as [id, title] (id)}<li><a href="#{id}">{t(title)}</a></li>{/each}
  </ul>
</nav>

<section class="help" aria-labelledby="pasos">
  <h2 id="pasos">{t('help.steps')}</h2>
  <ol class="help-steps">
    {#each steps as [title, text] (title)}
      <li><strong>{t(title)}</strong><br />{t(text)}</li>
    {/each}
  </ol>
  <p class="notice">{t('help.steps.note')}</p>
</section>

<section class="help" aria-labelledby="simbolos">
  <h2 id="simbolos">{t('help.legends')}</h2>
  <HelpLegends />
</section>

<section class="help" aria-labelledby="copia">
  <h2 id="copia">{t('help.copy')}</h2>
  <p>{t('help.copy.text')}</p>
  <p>{t('help.copy.manual')}</p>
</section>

<section class="help" aria-labelledby="sin-internet">
  <h2 id="sin-internet">{t('help.offline')}</h2>
  <p>{t('help.offline.text')}</p>
</section>

<section class="help" aria-labelledby="extension">
  <h2 id="extension">{t('help.extension')}</h2>
  <p>{t('help.extension.text')}</p>
  <p>{t('help.extension.missing')}</p>
  <p>{t('help.extension.schedule')}</p>
</section>

<section class="help" aria-labelledby="privacidad">
  <h2 id="privacidad">{t('help.privacy')}</h2>
  <ul>
    <li>{t('help.privacy.local')}</li>
    <li>{t('help.privacy.ai')}</li>
    <li>{t('help.privacy.decide')}</li>
    <li>{t('help.privacy.name')}</li>
  </ul>
</section>
