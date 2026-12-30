// Los valores de prueba se construyen concatenando para que el propio escáner no los detecte en este fichero.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analizarTexto, dniValido, leerListaLocal, nieValido, rutaProhibida } from './detectores.mjs';

const tipos = (texto, opciones) => analizarTexto(texto, opciones).map((h) => h.tipo);

describe('DNI y NIE', () => {
  it('valida la letra de control', () => {
    assert.equal(dniValido('12345678', 'Z'), true);
    assert.equal(dniValido('12345678', 'A'), false);
    assert.equal(nieValido('X', '1234567', 'L'), true);
    assert.equal(nieValido('X', '1234567', 'A'), false);
  });

  it('detecta un DNI válido y no uno con letra incorrecta', () => {
    assert.deepEqual(tipos(`dni: ${'1234567'}${'8Z'}`), ['DNI']);
    assert.deepEqual(tipos(`dni: ${'1234567'}${'8A'}`), []);
  });

  it('detecta un NIE válido', () => {
    assert.deepEqual(tipos(`nie ${'X123'}${'4567L'}`), ['NIE']);
  });
});

describe('teléfonos e IBAN', () => {
  it('detecta móviles y fijos españoles', () => {
    assert.deepEqual(tipos(`tel ${'612'} 345 678`), ['teléfono']);
    assert.deepEqual(tipos(`tel +34 ${'912'}345678`), ['teléfono']);
  });

  it('no confunde fechas, versiones ni números cortos', () => {
    assert.deepEqual(tipos('fecha 2026-12-06, versión 1.2.3, 100 KB, puerto 5173'), []);
  });

  it('detecta un IBAN español', () => {
    assert.deepEqual(tipos(`iban ${'ES91'} 2100 0418 4502 0005 1332`), ['IBAN']);
  });
});

describe('correos', () => {
  it('permite dominios reservados para ejemplos', () => {
    assert.deepEqual(tipos('ana@example.com, tutor@centro.test, x@demo.example'), []);
  });

  it('no confunde paquetes con versión (paquete@1.2.3) con correos', () => {
    assert.deepEqual(tipos('"packageManager": "pnpm@11.10.0", lefthook-linux-x64@2.3.1, @scope/pkg@1.2.3-rc.1'), []);
  });

  it('permite cuentas de servicio de Google Cloud, que no son personas', () => {
    assert.deepEqual(tipos('saerta-web@saerta-pruebas.iam.gserviceaccount.com'), []);
  });

  it('no deja pasar dominios que solo se parecen al de las cuentas de servicio', () => {
    assert.deepEqual(tipos(`alguien@${'iam'}.gserviceaccount.com.otro.es`), ['correo']);
    assert.deepEqual(tipos(`alguien@${'fake'}iam.gserviceaccount.com`), ['correo']);
    assert.deepEqual(tipos(`alguien@${'gserviceaccount'}.com`), ['correo']);
  });

  it('marca cualquier otro dominio', () => {
    assert.deepEqual(tipos(`alguien@${'gmail'}.com`), ['correo']);
  });

  it('marca el dominio real del centro de forma específica', () => {
    assert.deepEqual(tipos(`p@${'colegio-real'}.es`, { dominiosCentro: ['colegio-real.es'] }), ['correo del centro']);
  });
});

describe('secretos', () => {
  it('detecta claves y tokens habituales', () => {
    assert.deepEqual(tipos(`k = ${'AIza'}${'A'.repeat(35)}`), ['API key de Google']);
    assert.deepEqual(tipos(`${'-----BEGIN '}PRIVATE KEY-----`), ['clave privada']);
    assert.deepEqual(tipos(`{"type": "${'service'}_account"}`), ['cuenta de servicio de Google']);
    assert.deepEqual(tipos(`client_secret = "${'x'.repeat(24)}"`), ['credencial en asignación']);
  });

  it('no marca asignaciones vacías o cortas', () => {
    assert.deepEqual(tipos('token = ""'), []);
    assert.deepEqual(tipos('password: "corta"'), []);
  });
});

describe('nombres de la lista local', () => {
  it('detecta nombres completos sin distinguir mayúsculas ni confundir subcadenas', () => {
    const nombres = ['Lucía Prueba'];
    assert.deepEqual(tipos('Observación de LUCÍA PRUEBA', { nombres }), ['nombre de la lista local']);
    assert.deepEqual(tipos('Lucía Pruebas no es la misma', { nombres }), []);
  });

  it('lee la lista local ignorando comentarios', () => {
    const lista = leerListaLocal('# comentario\nnombre: Ana Ejemplo\ndominio: centro.example\n\n');
    assert.deepEqual(lista, { nombres: ['Ana Ejemplo'], dominiosCentro: ['centro.example'] });
  });
});

describe('marca de ignorar y ocultación', () => {
  it('ignora líneas marcadas y nunca devuelve el valor completo', () => {
    assert.deepEqual(tipos(`${'1234567'}${'8Z'} // datos-sensibles:ignorar`), []);
    const [h] = analizarTexto(`${'1234567'}${'8Z'}`);
    assert.notEqual(h.muestra, `${'1234567'}${'8Z'}`);
  });
});

describe('rutas prohibidas', () => {
  it('bloquea secretos, exportaciones y hojas fuera de fixtures', () => {
    assert.ok(rutaProhibida('.env'));
    assert.ok(rutaProhibida('apps/web/.env.local'));
    assert.ok(rutaProhibida('.datos-sensibles.local'));
    assert.ok(rutaProhibida('infra/service-account.json'));
    assert.ok(rutaProhibida('exports/alumnado.json'));
    assert.ok(rutaProhibida('docs/notas.csv'));
  });

  it('permite ejemplos y fixtures', () => {
    assert.equal(rutaProhibida('.env.example'), null);
    assert.equal(rutaProhibida('packages/fixtures/alumnado.csv'), null);
    assert.equal(rutaProhibida('README.md'), null);
  });
});

describe('lockfile de pnpm', () => {
  const aviso = '    deprecated: Old versions are not supported. Contact autor@registro-npm.example.org';
  const correo = `alguien@${'paquete-npm'}.io`;
  const avisoReal = `    deprecated: Support may be purchased by contacting ${correo}`;

  it('ignora solo los avisos "deprecated" que publican los autores en npm', () => {
    assert.deepEqual(analizarTexto(avisoReal, { ruta: 'pnpm-lock.yaml' }), []);
  });

  it('sigue analizando esa misma línea en cualquier otro fichero', () => {
    assert.equal(analizarTexto(avisoReal, { ruta: 'docs/notas.md' }).length, 1);
    assert.equal(analizarTexto(avisoReal).length, 1);
  });

  it('sigue analizando el resto del lockfile', () => {
    const texto = `${aviso}\n    resolution: ${correo}\n`;
    assert.equal(analizarTexto(texto, { ruta: 'pnpm-lock.yaml' }).length, 1);
    assert.equal(analizarTexto(avisoReal, { ruta: 'apps/web/pnpm-lock.yaml.bak' }).length, 1);
  });
});
