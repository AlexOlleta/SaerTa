<script lang="ts">
import CloudIcon from '#lib/components/CloudIcon.svelte';
import { t } from '#lib/i18n/t.ts';

// La nota viene de Classroom: aquí no se edita. Va en el hueco del lápiz y solo informa.
const label = t('drafts.tag');
</script>

<span class="from-classroom" title={label}>
  <CloudIcon />
  <span class="visually-hidden">{label}</span>
</span>
