<script lang="ts">
import '../app.css';
import '../styles/controles.css';
import '../styles/clases.css';
import '../styles/visor.css';
import '../styles/correccion.css';
import '../styles/fichas.css';
import '../styles/pasos.css';
import '../styles/acceso.css';
import '../styles/anchura.css';
import '../styles/ayuda.css';
import ActionIcon from '#lib/components/ActionIcon.svelte';
import MainMenu from '#lib/components/MainMenu.svelte';
import { t } from '#lib/i18n/t.ts';
import type { LayoutProps } from './$types';

let { children, data }: LayoutProps = $props();
const year = new Date().getFullYear();
</script>

<a class="skip-link" href="#contenido">{t('layout.skipToContent')}</a>

<header class="site-header">
  <a class="brand" href="/"><img src="/logo.svg" alt={t('app.name')} width="135" height="48" /></a>
  {#if data.user}
    <MainMenu />
    <span class="user-name">{data.user.displayName}</span>
    <form method="POST" action="/auth/logout">
      <button type="submit"><ActionIcon name="logout" />{t('layout.logout')}</button>
    </form>
  {/if}
</header>

<main id="contenido" tabindex="-1">
  {#if data.demo}
    <p class="notice demo-banner">{t('demo.banner')}</p>
  {/if}
  {@render children()}
</main>

<footer class="site-footer">
  <p>{t('layout.footer', { year })}</p>
</footer>
