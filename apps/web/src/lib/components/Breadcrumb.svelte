<script lang="ts">
import { t } from '#lib/i18n/t.ts';

// El camino de vuelta: «< Mis clases · Clase · Tarea». Siempre empieza en Mis clases.
let { steps = [] }: { steps?: { href: string; label: string }[] } = $props();
</script>

<nav class="breadcrumb" aria-label={t('layout.breadcrumb')}>
  <a href="/clases"><span aria-hidden="true">&lt;&nbsp;</span>{t('courses.title')}</a>
  {#each steps as { href, label } (href)}
    <span aria-hidden="true">·</span>
    <a {href}>{label}</a>
  {/each}
</nav>
