<script lang="ts">
import { t } from '#lib/i18n/t.ts';
import { page } from '$app/state';

// Sin detalles técnicos ni datos: un 404 no distingue "no existe" de "no tienes permiso".
const notFound = $derived(page.status === 404);
</script>

<svelte:head>
  <title>{t('error.title')} · {t('app.name')}</title>
</svelte:head>

<h1>{notFound ? t('error.notFound') : t('error.generic')}</h1>
<p>{notFound ? t('error.notFoundText') : t('error.genericText')}</p>
<p><a href="/">{t('error.home')}</a></p>
