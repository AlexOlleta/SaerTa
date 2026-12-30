import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { cspDirectives } from './src/lib/server/security-headers.ts';

export default defineConfig({
  // No el 5173, el de Vite: así puede haber otra app en marcha. Google exige la dirección exacta.
  server: { port: 5174, strictPort: true },
  plugins: [
    sveltekit({
      compilerOptions: {
        // Runas en todo el proyecto salvo librerías. Se puede quitar con Svelte 6.
        runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true),
      },
      // Servidor Node, en el ordenador del docente (ADR 0002).
      adapter: adapter(),
      // Nonce distinto en cada respuesta; nada se prerenderiza.
      csp: { mode: 'nonce', directives: cspDirectives },
    }),
  ],
});
