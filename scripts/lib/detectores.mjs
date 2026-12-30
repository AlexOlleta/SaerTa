// Detectores de datos personales y secretos. Lógica pura: sin acceso a git ni a disco.

const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';

export function dniValido(numero, letra) {
  return LETRAS_DNI[Number(numero) % 23] === letra.toUpperCase();
}

export function nieValido(prefijo, numero, letra) {
  const base = { X: '0', Y: '1', Z: '2' }[prefijo.toUpperCase()];
  return base !== undefined && dniValido(base + numero, letra);
}

const DOMINIOS_PERMITIDOS = [
  /(^|\.)example\.(com|org|net)$/i,
  /\.(example|test|invalid|localhost)$/i,
  /^anthropic\.com$/i,
  /^users\.noreply\.github\.com$/i,
  // Cuentas de servicio de Google Cloud (`<cuenta>@<proyecto>.iam.gserviceaccount.com`): no son personas.
  /^[a-z0-9-]+\.iam\.gserviceaccount\.com$/i,
];

export function correoPermitido(dominio) {
  return DOMINIOS_PERMITIDOS.some((re) => re.test(dominio));
}

const SECRETOS = [
  ['clave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API key de Google', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['token OAuth de Google', /\bya29\.[0-9A-Za-z_-]{20,}/],
  ['secreto de cliente OAuth de Google', /\bGOCSPX-[0-9A-Za-z_-]{20,}/],
  ['API key de Anthropic', /\bsk-ant-[0-9A-Za-z_-]{20,}/],
  ['token de GitHub', /\bgh[pousr]_[0-9A-Za-z]{30,}/],
  ['cuenta de servicio de Google', /"type"\s*:\s*"service_account"/],
  [
    'credencial en asignación',
    /\b(?:token|secret|password|passwd|api[_-]?key|client[_-]?secret)\b\s*[:=]\s*['"][^'"\s]{16,}['"]/i,
  ],
];

const MARCA_IGNORAR = 'datos-sensibles:ignorar';

/**
 * En `pnpm-lock.yaml`, las líneas `deprecated:` son mensajes que los autores publican en npm
 * (a veces con su correo público). No son datos nuestros; el resto del lockfile sí se analiza.
 */
const esAvisoDelRegistro = (ruta, linea) =>
  /(^|[\\/])pnpm-lock\.yaml$/.test(ruta ?? '') && /^\s+deprecated: /.test(linea);

/**
 * Analiza un texto y devuelve los hallazgos.
 * @param {string} texto
 * @param {{ nombres?: string[], dominiosCentro?: string[], ruta?: string }} [opciones]
 * @returns {{ linea: number, tipo: string, muestra: string }[]}
 */
export function analizarTexto(texto, opciones = {}) {
  const nombres = (opciones.nombres ?? []).filter((n) => n.trim().length >= 3);
  const dominiosCentro = (opciones.dominiosCentro ?? []).map((d) => d.toLowerCase());
  const hallazgos = [];
  const lineas = texto.split(/\r?\n/);

  lineas.forEach((linea, i) => {
    if (linea.includes(MARCA_IGNORAR) || esAvisoDelRegistro(opciones.ruta, linea)) return;
    const anotar = (tipo, valor) => hallazgos.push({ linea: i + 1, tipo, muestra: ocultar(valor) });

    for (const m of linea.matchAll(/\b(\d{8})[\s-]?([A-Za-z])\b/g)) {
      if (dniValido(m[1], m[2])) anotar('DNI', m[0]);
    }
    for (const m of linea.matchAll(/\b([XYZxyz])[\s-]?(\d{7})[\s-]?([A-Za-z])\b/g)) {
      if (nieValido(m[1], m[2], m[3])) anotar('NIE', m[0]);
    }
    for (const m of linea.matchAll(/(?<![\d.])(?:\+34[\s-]?)?[6789]\d{2}[\s-]?\d{3}[\s-]?\d{3}(?![\d.])/g)) {
      anotar('teléfono', m[0]);
    }
    for (const m of linea.matchAll(/\bES\d{2}(?:[\s-]?\d{4}){5}\b/gi)) {
      anotar('IBAN', m[0]);
    }
    // El dominio debe acabar en un TLD de letras: así "paquete@1.2.3" no cuenta como correo.
    for (const m of linea.matchAll(/\b[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})\b/g)) {
      const dominio = m[1].toLowerCase();
      if (dominiosCentro.some((d) => dominio === d || dominio.endsWith(`.${d}`))) {
        anotar('correo del centro', m[0]);
      } else if (!correoPermitido(dominio)) {
        anotar('correo', m[0]);
      }
    }
    for (const [tipo, re] of SECRETOS) {
      const m = linea.match(re);
      if (m) anotar(tipo, m[0]);
    }
    const minuscula = linea.toLocaleLowerCase('es');
    for (const nombre of nombres) {
      const n = nombre.toLocaleLowerCase('es').trim();
      const re = new RegExp(`(^|[^\\p{L}])${escaparRegex(n)}([^\\p{L}]|$)`, 'u');
      if (re.test(minuscula)) anotar('nombre de la lista local', nombre);
    }
  });
  return hallazgos;
}

const RUTAS_PROHIBIDAS = [
  [/(^|\/)\.env(\..+)?$/, (r) => !/\.env\.example$/.test(r), 'fichero .env'],
  [/(^|\/)\.datos-sensibles\.local$/, () => true, 'lista local de datos sensibles'],
  [/\.(pem|key|p12|pfx)$/i, () => true, 'clave o certificado'],
  [/(^|\/)(service-account|credentials?)[^/]*\.json$/i, () => true, 'credenciales'],
  [/(^|\/)exports?\//i, () => true, 'carpeta de exportaciones'],
  [/\.(csv|xlsx?|ods)$/i, (r) => !r.startsWith('packages/fixtures/'), 'hoja de datos fuera de fixtures'],
];

export function rutaProhibida(ruta) {
  const r = ruta.replaceAll('\\', '/');
  for (const [re, aplica, motivo] of RUTAS_PROHIBIDAS) {
    if (re.test(r) && aplica(r)) return motivo;
  }
  return null;
}

export function leerListaLocal(texto) {
  const nombres = [];
  const dominiosCentro = [];
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.trim();
    if (!linea || linea.startsWith('#')) continue;
    const [clave, ...resto] = linea.split(':');
    const valor = resto.join(':').trim();
    if (clave.trim() === 'nombre' && valor) nombres.push(valor);
    if (clave.trim() === 'dominio' && valor) dominiosCentro.push(valor);
  }
  return { nombres, dominiosCentro };
}

function ocultar(valor) {
  const v = String(valor);
  if (v.length <= 4) return '****';
  return `${v.slice(0, 2)}${'*'.repeat(Math.min(v.length - 4, 12))}${v.slice(-2)}`;
}

function escaparRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
