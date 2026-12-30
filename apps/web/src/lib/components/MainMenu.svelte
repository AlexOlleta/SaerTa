<script lang="ts">
import { t } from '#lib/i18n/t.ts';
import { page } from '$app/state';

const links = [
  { href: '/clases', label: t('courses.title') },
  { href: '/ayuda', label: t('nav.help') },
];
/** `page`, la propia página; `true`, una de dentro. */
function current(href: string) {
  const { pathname } = page.url;
  if (pathname === href) return 'page';
  return pathname.startsWith(`${href}/`) ? 'true' : undefined;
}
</script>

<nav class="main-menu" aria-label={t('nav.label')}>
  {#each links as { href, label } (href)}<a {href} aria-current={current(href)}>{label}</a>{/each}
</nav>
