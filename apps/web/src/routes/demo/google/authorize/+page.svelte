<script lang="ts">
import { t } from '#lib/i18n/t.ts';
import type { PageProps } from './$types';

let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>{t(data.consentEmail ? 'demo.consentTitle' : 'demo.title')} · {t('app.name')}</title>
</svelte:head>

<h1>{t('demo.heading')}</h1>
{#if !data.valid || form?.invalid}
  <p class="notice" role="alert">{t('demo.error')}</p>
  <p><a href="/acceso">{t('login.title')}</a></p>
{:else if data.consentEmail}
  <h2>{t('demo.consentTitle')}</h2>
  <p>{t('demo.consent', { email: data.consentEmail })}</p>
  {#if data.asksDrive}<p>{t('demo.consentDrive')}</p>{/if}
  {#if data.asksCopy}<p>{t('demo.consentCopy')}</p>{/if}
  <form method="POST" class="consent-actions">
    <button type="submit" name="decision" value="permitir">{t('demo.allow')}</button>
    <button type="submit" name="decision" value="denegar" class="secondary">{t('demo.deny')}</button>
  </form>
{:else}
  <p>{t('demo.intro', { domain: data.domain })}</p>
  <form method="POST" class="accounts">
    <ul>
      {#each data.accounts as account (account.subject)}
        <li>
          <button type="submit" name="cuenta" value={account.subject}>
            <span class="account-name">{account.name}</span>
            <span class="account-detail">{account.email}</span>
          </button>
        </li>
      {/each}
    </ul>
  </form>
{/if}
