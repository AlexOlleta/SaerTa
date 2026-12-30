<script lang="ts">
import { strokes } from '#lib/action.ts';
</script>

<!-- El lápiz. Decorativo: el nombre accesible lo pone quien lo usa. -->
<svg viewBox="0 0 24 24" width="24" height="24" class="line-icon" aria-hidden="true" focusable="false">
  <path d={strokes.edit} />
</svg>
