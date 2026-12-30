<script lang="ts">
import { t } from '#lib/i18n/t.ts';

// La nota viene de Classroom: aquí no se edita. Va en el hueco del lápiz y solo informa.
const label = t('drafts.tag');
</script>

<span class="from-classroom" title={label}>
  <svg class="line-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M7 19a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.2A3.9 3.9 0 0 1 17.5 19z" />
  </svg>
  <span class="visually-hidden">{label}</span>
</span>
