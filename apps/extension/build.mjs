// Compila la extensión en `dist/`, la carpeta que se carga en Chrome. Cada script sale en un solo fichero.
// `--puerto` y `--salida` son para los E2E, que usan otra dirección de la app.
import { cp, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';

const root = import.meta.dirname;
const { values } = parseArgs({
  options: { puerto: { type: 'string', default: '5174' }, salida: { type: 'string', default: 'dist' } },
});
if (!/^\d+$/.test(values.puerto)) throw new Error('puerto no válido');
const app = `http://localhost:${values.puerto}`;
const outDir = resolve(root, values.salida);

for (const [index, name] of ['background', 'app', 'classroom'].entries()) {
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    define: { APP_ORIGIN: JSON.stringify(app) },
    build: {
      outDir,
      emptyOutDir: index === 0,
      // Legible: quien la instale puede leer lo que hace.
      minify: false,
      lib: {
        entry: join(root, 'src', `${name}.ts`),
        formats: ['iife'],
        name: 'saerta',
        fileName: () => `${name}.js`,
      },
    },
  });
}
const manifest = {
  manifest_version: 3,
  name: 'SaerTa para Classroom',
  version: '0.4.0',
  description: 'Lleva a Classroom la rúbrica, la nota y el comentario que has validado en SaerTa.',
  minimum_chrome_version: '120',
  icons: Object.fromEntries([16, 32, 48, 128].map((size) => [size, `icons/${size}.png`])),
  permissions: ['storage', 'alarms'],
  // Para preguntar a la app, a la hora programada, si el envío sigue en pie.
  host_permissions: [`${app}/*`],
  background: { service_worker: 'background.js' },
  content_scripts: [
    { matches: [`${app}/*`], js: ['app.js'] },
    { matches: ['https://classroom.google.com/*'], js: ['classroom.js'] },
  ],
};
await cp(join(root, 'icons'), join(outDir, 'icons'), { recursive: true });
await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Extensión lista en ${outDir}`);
