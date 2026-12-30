#!/usr/bin/env node
// Escáner de datos personales y secretos.
//   --staged  (por defecto) analiza lo preparado para commit, leyendo el índice de git
//   --all     analiza todos los ficheros versionados (CI) o, si aún no hay git, todo el proyecto
// Sale con código 1 si encuentra algo. No muestra los valores completos.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { analizarTexto, leerListaLocal, rutaProhibida } from './lib/detectores.mjs';
import { listarSinGit } from './lib/ficheros.mjs';

const modo = process.argv.includes('--all') ? 'all' : 'staged';

function git(args) {
  return execFileSync('git', args, { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
}

const lista = (args) => git(args).toString('utf8').split('\0').filter(Boolean);

function rutasAnalizadas() {
  if (modo === 'staged') return lista(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']);
  return existsSync('.git') ? lista(['ls-files', '-z']) : listarSinGit('.');
}

const rutas = rutasAnalizadas();

const listaLocal = existsSync('.datos-sensibles.local')
  ? leerListaLocal(readFileSync('.datos-sensibles.local', 'utf8'))
  : { nombres: [], dominiosCentro: [] };
if (process.env.SAERTA_DOMINIO_CENTRO) listaLocal.dominiosCentro.push(process.env.SAERTA_DOMINIO_CENTRO);

let problemas = 0;

for (const ruta of rutas) {
  const motivo = rutaProhibida(ruta);
  if (motivo) {
    console.error(`✖ ${ruta}: ruta prohibida (${motivo})`);
    problemas++;
    continue;
  }
  let contenido;
  try {
    contenido = modo === 'all' ? readFileSync(ruta) : git(['show', `:${ruta}`]);
  } catch {
    continue;
  }
  if (contenido.subarray(0, 8000).includes(0)) continue; // binario
  for (const h of analizarTexto(contenido.toString('utf8'), { ...listaLocal, ruta })) {
    console.error(`✖ ${ruta}:${h.linea}: posible ${h.tipo} (${h.muestra})`);
    problemas++;
  }
}

if (problemas > 0) {
  console.error(
    `\n${problemas} posible(s) dato(s) personal(es) o secreto(s). Usa datos inventados de packages/fixtures/ ` +
      'y dominios example.com / .test. Si es un falso positivo, corrige el detector con su test (no uses --no-verify).',
  );
  process.exit(1);
}
console.log(`✔ Escáner de datos personales: ${rutas.length} fichero(s) sin hallazgos.`);
