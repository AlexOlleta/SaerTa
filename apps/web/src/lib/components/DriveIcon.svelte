<script lang="ts">
// Icono de Drive, dibujado aquí (sin dependencias, CSP). Decorativo: el nombre accesible lo pone quien lo usa.
let { size = 24 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path fill="#137333" d="M8.5 3 12 9 4.5 22 1 16z" />
  <path fill="#fbbc04" d="M8.5 3h7L23 16h-7z" />
  <path fill="#1967d2" d="M8 16h15l-3.5 6h-15z" />
</svg>
