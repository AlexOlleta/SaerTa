#!/usr/bin/env node
// Escáner de secretos externo (gitleaks; ADR 0001).
//   (por defecto)   lo preparado para commit
//   --all           todo el historial de git (CI)
//   --obligatorio   falla si la herramienta no está instalada (CI); en local solo avisa
// Nunca muestra los secretos completos (--redact).

import { spawnSync } from 'node:child_process';

const HERRAMIENTA = 'gitleaks';
const todo = process.argv.includes('--all');
const obligatorio = process.argv.includes('--obligatorio');

const instalada = spawnSync(HERRAMIENTA, ['version'], { encoding: 'utf8' });
if (instalada.error || instalada.status !== 0) {
  const mensaje = `${HERRAMIENTA} no está instalado. Instálalo (https://github.com/gitleaks/gitleaks) para que el pre-commit busque secretos.`;
  if (obligatorio) {
    console.error(`✖ ${mensaje}`);
    process.exit(1);
  }
  console.warn(`⚠ ${mensaje} Se omite este paso; la CI lo ejecuta siempre.`);
  process.exit(0);
}

const args = todo
  ? ['git', '--redact', '--no-banner', '--exit-code', '1', '.']
  : ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--exit-code', '1'];
const resultado = spawnSync(HERRAMIENTA, args, { stdio: 'inherit' });

if (resultado.status !== 0) {
  console.error(
    `\n✖ ${HERRAMIENTA} ha encontrado posibles secretos (o ha fallado). Quítalos del cambio; ` +
      'si ya se subieron, revócalos. No uses --no-verify.',
  );
  process.exit(1);
}
console.log(`✔ ${HERRAMIENTA}: sin secretos.`);
