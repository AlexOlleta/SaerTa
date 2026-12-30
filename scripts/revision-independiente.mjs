#!/usr/bin/env node
// Revisión ciega por otro modelo.
//   (por defecto)  revisa lo preparado para commit
//   --push         revisa los commits que aún no están en el remoto (hook pre-push)
// El revisor se elige con SAERTA_REVISOR (gemini por defecto, o claude). Se ejecuta en un
// proceso nuevo, dentro de una carpeta temporal vacía, y solo recibe el diff,
// docs/estandares.md y scripts/checklist-revision.md. Sale con 1 salvo "VEREDICTO: APTO".

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { comandoRevisor, construirPrompt, interpretarVeredicto } from './lib/revision.mjs';

const ARBOL_VACIO = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const OPCIONES_DIFF = ['--no-color', '--no-ext-diff', '--no-textconv'];
const enWindows = process.platform === 'win32';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function existeRef(ref) {
  try {
    git(['rev-parse', '--verify', '--quiet', ref]);
    return true;
  } catch {
    return false;
  }
}

function obtenerDiff() {
  if (!process.argv.includes('--push')) return git(['diff', '--cached', ...OPCIONES_DIFF]);
  const base = ['@{push}', '@{upstream}', 'origin/main'].find(existeRef);
  return base
    ? git(['diff', ...OPCIONES_DIFF, `${base}...HEAD`])
    : git(['diff', ...OPCIONES_DIFF, ARBOL_VACIO, 'HEAD']);
}

function fallar(mensaje) {
  console.error(`✖ Revisión independiente: ${mensaje}`);
  process.exit(1);
}

let revisor;
let prompt;
try {
  revisor = comandoRevisor(process.env.SAERTA_REVISOR || undefined);
  const diff = obtenerDiff();
  if (!diff.trim()) {
    console.log('✔ Revisión independiente: no hay cambios que revisar.');
    process.exit(0);
  }
  prompt = construirPrompt({
    diff,
    estandares: readFileSync('docs/estandares.md', 'utf8'),
    checklist: readFileSync('scripts/checklist-revision.md', 'utf8'),
  });
} catch (error) {
  fallar(error.message);
}

const carpeta = mkdtempSync(join(tmpdir(), 'saerta-revision-'));
console.log(`… Revisión ciega con ${revisor.cmd} (puede tardar unos minutos)`);
// En Windows los CLI de npm son .cmd y necesitan shell; los argumentos son fijos, no vienen del usuario.
const args = enWindows ? revisor.args.map((a) => (a === '' || /\s/.test(a) ? `"${a}"` : a)) : revisor.args;
const resultado = spawnSync(revisor.cmd, args, {
  cwd: carpeta,
  input: prompt,
  encoding: 'utf8',
  shell: enWindows,
  timeout: 10 * 60 * 1000,
  maxBuffer: 16 * 1024 * 1024,
});
rmSync(carpeta, { recursive: true, force: true });

if (resultado.error || resultado.status !== 0) {
  const detalle = resultado.error?.message ?? resultado.stderr?.trim().split('\n').at(-1) ?? '';
  fallar(`el revisor "${revisor.cmd}" no respondió correctamente (${detalle}). ¿Está instalado y con sesión iniciada?`);
}

const respuesta = resultado.stdout ?? '';
mkdirSync('.revisiones', { recursive: true });
const informe = join('.revisiones', `${new Date().toISOString().replaceAll(':', '-')}-${revisor.cmd}.md`);
writeFileSync(informe, respuesta);
console.log(respuesta.trim());

if (interpretarVeredicto(respuesta) !== 'APTO') {
  fallar(`NO APTO (informe en ${informe}). Corrige y vuelve a intentarlo; no uses --no-verify.`);
}
console.log(`✔ Revisión independiente: APTO (informe en ${informe}).`);
