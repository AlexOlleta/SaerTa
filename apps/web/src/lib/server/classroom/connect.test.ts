import { GoogleAccessStore } from '@saerta/data';
import { CLASSROOM_SCOPES, DRIVE_COPY_SCOPE, DRIVE_SCOPE } from '@saerta/integrations';
import { describe, expect, it, vi } from 'vitest';
import { claimsFor, config, NOW, ORIGIN } from '../auth/auth.testing';
import {
  type ConnectDeps,
  connectPath,
  connectReason,
  copyPath,
  drivePath,
  finishClassroomAuth,
  parseClassroomFlow,
  safeReturnPath,
  serializeClassroomFlow,
  startClassroomAuth,
} from './connect';

const session = { token: 'sesion-1', subject: '1000001' };
const TASK = '/clases/c1/tareas/t1';

function setup({ claims = {}, scopes = [...CLASSROOM_SCOPES] as string[], fail = false } = {}) {
  const access = new GoogleAccessStore();
  const exchange = vi.fn<ConnectDeps['exchange']>(async () => {
    if (fail) throw new Error('dato privado');
    return { idToken: 'id', accessToken: 'acceso', expiresInSeconds: 3600, scopes };
  });
  let nonce = '';
  const deps: ConnectDeps = {
    access,
    oauth: config,
    exchange,
    verifyIdToken: async () => claimsFor({ nonce, ...claims }),
    now: () => NOW,
  };
  async function connect(query: Record<string, string> = {}, returnTo = TASK, drive = false) {
    const { flow } = await startClassroomAuth(config, 'docente.prueba@centro.test', ORIGIN, returnTo, {
      ask: drive ? 'drive' : null,
    });
    nonce = flow.nonce;
    const params = new URLSearchParams({ state: flow.state, code: 'codigo', ...query });
    const cookie = parseClassroomFlow(serializeClassroomFlow(flow));
    return finishClassroomAuth(deps, new URL(`${ORIGIN}/auth/classroom/callback?${params}`), cookie, session);
  }
  return { access, exchange, connect, deps };
}

describe('startClassroomAuth', () => {
  it('asks only for reading, for the signed-in account', async () => {
    const { location } = await startClassroomAuth(config, 'docente.prueba@centro.test', ORIGIN, null);
    const { searchParams } = new URL(location);
    const scopes = (searchParams.get('scope') ?? '').split(' ').filter((s) => s !== 'openid');
    expect(scopes).toEqual([...CLASSROOM_SCOPES]);
    expect(scopes.every((s) => s.endsWith('.readonly'))).toBe(true);
    expect(searchParams.get('login_hint')).toBe('docente.prueba@centro.test');
    // Nunca un token de refresco (ADR 0006).
    expect(searchParams.get('access_type')).toBeNull();
  });
});

describe('finishClassroomAuth', () => {
  it('keeps the token for this session only and goes back to the wanted page', async () => {
    const { access, connect } = setup();
    expect(await connect()).toEqual({ connected: true, location: TASK });
    expect(await access.get(session.token, NOW)).toBe('acceso');
    expect(await access.get('otra-sesion', NOW)).toBeNull();
    expect(await access.get(session.token, new Date(NOW.getTime() + 3_600_000))).toBeNull();
  });

  it('accepts the equivalent name Google may give to the submissions permission', async () => {
    const { connect } = setup({
      scopes: CLASSROOM_SCOPES.map((s) => s.replace('coursework.students', 'student-submissions.students')),
    });
    expect((await connect()).connected).toBe(true);
  });

  it('logs which permission is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await setup({ scopes: CLASSROOM_SCOPES.slice(0, 2) }).connect();
    expect(warn).toHaveBeenCalledWith('classroom: faltan permisos', CLASSROOM_SCOPES[2]);
    warn.mockRestore();
  });

  it.each([
    ['another account', { claims: { sub: '999' } }, {}, 'error'],
    ['another domain', { claims: { hd: 'otro.test' } }, {}, 'error'],
    ['another nonce', { claims: { nonce: 'x' } }, {}, 'error'],
    ['a missing permission', { scopes: [CLASSROOM_SCOPES[0]] }, {}, 'permiso'],
    ['a refusal', {}, { error: 'access_denied' }, 'permiso'],
    ['another state', {}, { state: 'x' }, 'error'],
    ['no code', {}, { code: '' }, 'error'],
    ['a Google failure', { fail: true }, {}, 'error'],
  ])('does not connect with %s', async (_name, options, query, motivo) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { access, connect } = setup(options);
    const result = await connect(query as Record<string, string>);
    expect(result).toEqual({ connected: false, location: connectPath(TASK, motivo as 'error') });
    expect(access.size).toBe(0);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/privado|@/);
    warn.mockRestore();
  });

  it('does not connect without the cookie of the attempt', async () => {
    const { deps, exchange } = setup();
    expect(parseClassroomFlow('basura')).toBeNull();
    const url = new URL(`${ORIGIN}/auth/classroom/callback?code=x&state=y`);
    expect((await finishClassroomAuth(deps, url, null, session)).connected).toBe(false);
    expect(exchange).not.toHaveBeenCalled();
  });
});

describe('Drive permission', () => {
  const DOWNLOAD = `${TASK}/descarga`;
  const all = [...CLASSROOM_SCOPES, DRIVE_SCOPE];

  it('is only asked for when downloading', async () => {
    expect(drivePath(DOWNLOAD)).toBe(`/auth/classroom?${new URLSearchParams({ volver: DOWNLOAD, drive: '1' })}`);
    const { location } = await startClassroomAuth(config, 'docente.prueba@centro.test', ORIGIN, DOWNLOAD, {
      ask: 'drive',
    });
    expect(new URL(location).searchParams.get('scope')).toBe(['openid', ...all].join(' '));
  });

  it('is remembered with the token, also if Google adds it on its own', async () => {
    for (const drive of [true, false]) {
      const { access, connect } = setup({ scopes: all });
      expect(await connect({}, DOWNLOAD, drive)).toEqual({ connected: true, location: DOWNLOAD });
      expect(await access.canReadDrive(session.token, NOW)).toBe(true);
    }
  });

  it('without it, the classes are still connected and the page explains it', async () => {
    const { access, connect } = setup();
    expect(await connect({}, DOWNLOAD, true)).toEqual({ connected: true, location: `${DOWNLOAD}?motivo=permiso` });
    expect(await access.get(session.token, NOW)).toBe('acceso');
    expect(await access.canReadDrive(session.token, NOW)).toBe(false);
  });

  it('refusing it goes back to the download, not to the connection page', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { connect } = setup();
    const refused = await connect({ error: 'access_denied' }, DOWNLOAD, true);
    expect(refused).toEqual({ connected: false, location: `${DOWNLOAD}?motivo=permiso` });
    warn.mockRestore();
  });
});

describe('copy permission', () => {
  const COPY = `${TASK}/copia`;

  it('is asked for on its own, keeping what the session already had', async () => {
    expect(copyPath(COPY)).toBe(`/auth/classroom?${new URLSearchParams({ volver: COPY, copia: '1' })}`);
    const scopes = async (held: ('drive' | 'copy')[]) => {
      const options = { ask: 'copy' as const, held };
      const { location } = await startClassroomAuth(config, 'docente.prueba@centro.test', ORIGIN, COPY, options);
      return (new URL(location).searchParams.get('scope') ?? '').split(' ').slice(1);
    };
    expect(await scopes([])).toEqual([...CLASSROOM_SCOPES, DRIVE_COPY_SCOPE]);
    expect(await scopes(['drive'])).toEqual([...CLASSROOM_SCOPES, DRIVE_SCOPE, DRIVE_COPY_SCOPE]);
  });

  it('is remembered apart from reading Drive', async () => {
    const { access, connect } = setup({ scopes: [...CLASSROOM_SCOPES, DRIVE_COPY_SCOPE] });
    await connect({}, COPY);
    expect(await access.canCopyToDrive(session.token, NOW)).toBe(true);
    expect(await access.canReadDrive(session.token, NOW)).toBe(false);
  });
});

describe('return path', () => {
  it('only accepts class pages of the app', () => {
    for (const ok of ['/clases', '/clases/abc_1-2', TASK, `${TASK}/descarga`, `${TASK}/copia`])
      expect(safeReturnPath(ok)).toBe(ok);
    for (const bad of [
      null,
      '',
      '/',
      '//malo.test',
      'https://malo.test/clases',
      '/clases/../x',
      '/clases/a?b',
      '/tic',
    ]) {
      expect(safeReturnPath(bad)).toBe('/clases');
    }
  });

  it('puts the reason in the page and ignores unknown ones', () => {
    const reason = (path: string) => connectReason(new URL(path, ORIGIN));
    expect(reason(connectPath(TASK, 'bloqueado'))).toBe('bloqueado');
    expect(reason(connectPath(TASK))).toBeNull();
    expect(reason('/classroom/conectar?motivo=otro')).toBeNull();
  });
});
