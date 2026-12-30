<script lang="ts">
import StateIcon from '#lib/components/StateIcon.svelte';
import { t } from '#lib/i18n/t.ts';

/** Un reloj y cuánto. «Con retraso» solo se ve si no se sabe cuánto; un lector de pantalla lo oye siempre. */
let { delay }: { delay: string | null } = $props();
</script>

<span class="state state-late">
  <StateIcon name="late" />
  {#if delay}
    <span class="visually-hidden">{`${t('punctuality.late')}: `}</span>{delay}
  {:else}
    {t('punctuality.late')}
  {/if}
</span>
