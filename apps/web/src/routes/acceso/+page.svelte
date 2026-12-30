<script lang="ts">
import GoogleIcon from '#lib/components/GoogleIcon.svelte';
import { t } from '#lib/i18n/t.ts';
import type { PageProps } from './$types';

let { data }: PageProps = $props();

const messages = {
  dominio: 'login.error.dominio',
  caducada: 'login.error.caducada',
  error: 'login.error.error',
} as const;
</script>

<svelte:head>
  <title>{t('login.title')} · {t('app.name')}</title>
</svelte:head>

<div class="login">
  <h1>{t('login.heading')}</h1>
  <p class="login-intro">{t('login.intro')}</p>

  {#if data.reason}
    <p class="notice" role="alert">{t(messages[data.reason])}</p>
  {/if}

  <a
    class="button google-button"
    href="/auth/login"
    data-sveltekit-reload
    data-sveltekit-preload-data="off"
  >
    <GoogleIcon />
    {t('login.button')}
  </a>
</div>
