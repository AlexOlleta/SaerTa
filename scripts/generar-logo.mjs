#!/usr/bin/env node
// Crea los ficheros del logo a partir de `lib/logo.mjs` (ADR 0012). Necesita el Chromium de los E2E para los PNG.
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { icon, ripple, stroke, toSvg, word } from './lib/logo.mjs';

const root = join(import.meta.dirname, '..');
const web = join(root, 'apps/web/static');
const extension = join(root, 'apps/extension');
const square = { viewBox: '0 0 64 64', title: 'SaerTa' };

await writeFile(join(web, 'logo.svg'), toSvg(word(), { viewBox: '-7 6 314 112', title: 'SaerTa' }));
await writeFile(join(web, 'favicon.svg'), toSvg(icon({ small: true }), square));
await writeFile(join(web, 'trazo.svg'), toSvg(stroke(), { viewBox: '0 0 96 12', title: 'Trazo' }));
await writeFile(join(web, 'onda.svg'), toSvg(ripple(), { viewBox: '0 0 60 10', title: 'Onda' }));
// El panel de la extensión lo dibuja pieza a pieza: la página de Classroom podría bloquear una imagen.
await writeFile(join(extension, 'src/logo.json'), `${JSON.stringify(icon({ small: true }), null, 2)}\n`);

const { chromium } = createRequire(join(root, 'apps/web/package.json'))('@playwright/test');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await mkdir(join(extension, 'icons'), { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    const svg = toSvg(icon({ small: size <= 32 }), square).replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
    await page.screenshot({ path: join(extension, 'icons', `${size}.png`), omitBackground: true });
  }
} finally {
  await browser.close();
}
console.log('Logo listo: apps/web/static y apps/extension');
