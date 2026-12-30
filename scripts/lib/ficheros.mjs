// Ficheros del proyecto cuando todavía no hay repositorio git.
import { readdirSync } from 'node:fs';

// Lo mismo que excluye .gitignore y puede aparecer en cualquier carpeta. En la duda, se analiza.
const CARPETAS = new Set([
  'node_modules',
  '.svelte-kit',
  'build',
  'dist',
  'coverage',
  'reports',
  '.stryker-tmp',
  'playwright-report',
  'test-results',
  '.revisiones',
  '.claude',
]);
const FICHEROS = /^(\.env(\.(?!example$).+)?|\.datos-sensibles\.local)$/;

/** Rutas relativas a `raiz`, con `/`. */
export function listarSinGit(raiz, carpeta = '') {
  return readdirSync(`${raiz}/${carpeta}`, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = carpeta + entrada.name;
    if (entrada.isDirectory()) return CARPETAS.has(entrada.name) ? [] : listarSinGit(raiz, `${ruta}/`);
    return entrada.isFile() && !FICHEROS.test(entrada.name) ? [ruta] : [];
  });
}
