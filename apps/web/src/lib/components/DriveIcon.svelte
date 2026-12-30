<script lang="ts">
// Icono de Drive, dibujado aquí (sin dependencias, CSP). Decorativo: el nombre accesible lo pone quien lo usa.
// `plain`: de un solo color, para los botones oscuros, donde los suyos no se verían.
let { size = 24, plain = false }: { size?: number; plain?: boolean } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path fill={plain ? 'currentColor' : '#137333'} opacity={plain ? 0.8 : 1} d="M8.5 3 12 9 4.5 22 1 16z" />
  <path fill={plain ? 'currentColor' : '#fbbc04'} d="M8.5 3h7L23 16h-7z" />
  <path fill={plain ? 'currentColor' : '#1967d2'} opacity={plain ? 0.6 : 1} d="M8 16h15l-3.5 6h-15z" />
</svg>
