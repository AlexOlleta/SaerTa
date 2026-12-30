// Copia de una tarea en el Drive del docente (docs/specs/copia-drive.md y ADR 0015).
import { createHash } from 'node:crypto';
import { parseTaskCopy, serializeTaskCopy } from '@saerta/data';
import { recode, type TaskDownload, type TaskKey, taskCode } from '@saerta/domain';
import { ClassroomError, type CopyItem, type DriveCopyClient, DriveError } from '@saerta/integrations';
import type { CorrectionDeps } from '#lib/server/correction/load.ts';
import { exclusive } from '#lib/server/downloads/download.ts';
import type { TaskRequest } from '#lib/server/downloads/page.ts';
import { mediaType } from '#lib/server/downloads/view.ts';
import { inParallel } from '#lib/server/in-parallel.ts';

export interface CopyDeps extends CorrectionDeps {
  copies: DriveCopyClient;
  newId: () => string;
}

export type CopyFailure =
  /** De la descarga: otra cosa en marcha con la tarea, la API sin habilitar o la carpeta local. */
  | 'ocupada'
  | 'drive'
  | 'carpeta'
  | 'lleno'
  | 'corte'
  /** Al guardar. Las dos últimas se pueden confirmar. */
  | 'nada'
  | 'faltan'
  | 'otra'
  | 'sinAdjuntos'
  /** Al traer. La última se puede confirmar. */
  | 'sinCopia'
  | 'ilegible'
  | 'programado'
  | 'local';
export type CopyResult = { ok: true; works: number } | { ok: false; reason: CopyFailure };
const no = (reason: CopyFailure): CopyResult => ({ ok: false, reason });

const text = new TextDecoder();
const isText = (name: string) => /\.(md|txt)$/.test(name);
const mimeType = (name: string) => mediaType(name) ?? (name.endsWith('.md') ? 'text/markdown' : 'text/plain');
const md5 = (bytes: Uint8Array) => createHash('md5').update(bytes).digest('hex');
const filesOf = (task: TaskDownload | null) => task?.submissions.flatMap((s) => s.files) ?? [];
const taskMark = ({ courseId, workId }: TaskKey) => ({ task: `${courseId}.${workId}` });

/** Lo de Drive falla con su motivo; sin permiso, `readClassroom` vuelve a pedirlo. */
async function withDrive<T>(work: () => Promise<T>): Promise<T | { ok: false; reason: CopyFailure }> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof DriveError)) throw error;
    if (error.code === 'unauthorized') throw new ClassroomError('unauthorized', 401);
    console.warn('copia: fallo de Drive', error.code);
    return { ok: false, reason: error.code === 'api_disabled' ? 'drive' : error.code === 'full' ? 'lleno' : 'corte' };
  }
}

/** Google confirma que sigue siendo docente de la clase, antes de nada. */
async function readTask({ classroom, store }: CopyDeps, { accessToken, owner, courseId, workId }: TaskRequest) {
  const course = await classroom.getCourse(accessToken, courseId);
  const work = await classroom.getCourseWork(accessToken, course.id, workId);
  const key: TaskKey = { owner, courseId: course.id, workId: work.id };
  return { course, work, key, local: await store.find(key) };
}

async function readRemote({ copies }: CopyDeps, accessToken: string, key: TaskKey) {
  const items = await copies.find(accessToken, taskMark(key));
  const kind = (name: string) => items.filter((i) => i.props['saerta'] === name);
  // Si hubiera dos, la más reciente.
  const [copy = null] = kind('copy').sort((a, b) => (b.props['at'] ?? '').localeCompare(a.props['at'] ?? ''));
  return { folder: kind('folder')[0] ?? null, works: kind('work'), copy };
}

async function countCorrections({ corrections }: CopyDeps, local: TaskDownload | null) {
  if (!local) return 0;
  return [...(await corrections.read(local)).values()].filter((c) => c.proposal || c.validation).length;
}

/** Lo que hay aquí y en Drive. `canCopy`: sin permiso no se pregunta a Drive. */
export async function loadCopyPage(deps: CopyDeps, request: TaskRequest, canCopy: boolean) {
  const { course, work, key, local } = await readTask(deps, request);
  const remote = canCopy ? await withDrive(() => readRemote(deps, request.accessToken, key)) : null;
  const failed = remote !== null && 'ok' in remote;
  const found = failed ? null : remote;
  const at = new Date(found?.copy?.props['at'] ?? '');
  return {
    course: { id: course.id, title: [course.name, course.section].filter(Boolean).join(' · ') },
    work: { id: work.id, title: work.title },
    coded: (local?.submissions.length ?? 0) > 0,
    files: filesOf(local).length,
    corrections: await countCorrections(deps, local),
    failure: failed ? remote.reason : null,
    copy: found?.copy
      ? {
          at: Number.isNaN(at.getTime()) ? null : at,
          files: found.works.length,
          folder: found.folder?.id ?? null,
          /** La guardó o la trajo este ordenador, y nadie la ha cambiado después. */
          known: found.copy.props['copy'] === local?.copy,
        }
      : null,
  };
}

async function save(deps: CopyDeps, request: TaskRequest, replace: boolean): Promise<CopyResult> {
  const { store, copies, corrections } = deps;
  const { accessToken: token } = request;
  const { work, key, local } = await readTask(deps, request);
  if (!local || local.submissions.length === 0) return no('nada');
  const remote = await readRemote(deps, token, key);
  const names = filesOf(local);
  if (!replace) {
    if (remote.copy && remote.copy.props['copy'] !== local.copy) return no('otra');
    if (names.length === 0 && remote.works.length > 0) return no('sinAdjuntos');
  }
  // Antes de tocar Drive: una copia a la que le falta algo no sirve.
  const contents = new Map<string, Uint8Array>();
  for (const name of names) {
    const bytes = await store.read(local.number, name);
    if (!bytes) return no('faltan');
    contents.set(name, bytes);
  }

  const folder = async (item: CopyItem | null | undefined, name: string, parent: string | null, props: object) =>
    item?.id ?? (await copies.createFolder(token, { name, parent, props: { ...props } }));
  const place = async (kind: string, name: string, parent: string | null) =>
    folder((await copies.find(token, { saerta: kind }))[0], name, parent, { saerta: kind });
  const root = await place('root', 'SaerTa', null);
  const hidden = await place('private', '_no-compartir', root);
  const title = `${taskCode(local.number)} · ${work.title}`;
  const mark = taskMark(key);
  const parent = await folder(remote.folder, title, root, { saerta: 'folder', ...mark });

  const old = new Map(remote.works.map((w) => [w.name, w]));
  await inParallel([...contents], async ([name, bytes]) => {
    const before = old.get(name);
    if (before?.md5 === md5(bytes)) return;
    const item = { name, parent, mimeType: mimeType(name), props: { saerta: 'work', ...mark } };
    await copies.upload(token, item, bytes, before?.id ?? null);
  });
  // Lo último: hasta aquí, la copia anterior sigue diciendo lo que hay.
  const id = deps.newId();
  const { copy: _previous, ...task } = local;
  const content = serializeTaskCopy({ id, task, corrections: await corrections.content(local) });
  const props = { saerta: 'copy', ...mark, copy: id, at: deps.now().toISOString() };
  const item = { name: `${title}.json`, parent: hidden, mimeType: 'application/json', props };
  await copies.upload(token, item, new TextEncoder().encode(content), remote.copy?.id ?? null);
  await store.save({ ...local, copy: id });
  await inParallel(
    remote.works.filter((w) => old.get(w.name) !== w || !contents.has(w.name)),
    ({ id: extra }) => copies.trash(token, extra),
  );
  return { ok: true, works: names.length };
}

async function restore(deps: CopyDeps, request: TaskRequest, replace: boolean): Promise<CopyResult> {
  const { store, copies, corrections } = deps;
  const { accessToken: token } = request;
  const { key, local } = await readTask(deps, request);
  const remote = await readRemote(deps, token, key);
  if (!remote.copy) return no('sinCopia');
  const schedule = local && (await corrections.schedule(local));
  if (schedule && schedule.at > deps.now()) return no('programado');
  if (!replace && (filesOf(local).length > 0 || (await countCorrections(deps, local)) > 0)) return no('local');

  // Todo a la memoria antes de cambiar nada aquí.
  const raw = text.decode(await copies.read(token, remote.copy.id));
  const copy = parseTaskCopy(raw);
  const same = (other: TaskKey) =>
    other.owner === key.owner && other.courseId === key.courseId && other.workId === key.workId;
  if (!copy || !same(copy.task) || !same(copy.corrections)) return no('ilegible');
  const ids = new Map(remote.works.map((w) => [w.name, w.id]));
  const names = filesOf(copy.task);
  if (names.some((name) => !ids.has(name) || !name.startsWith(`${taskCode(copy.task.number)}-`))) return no('ilegible');
  const contents = new Map<string, Uint8Array>();
  await inParallel(names, async (name) => {
    contents.set(name, await copies.read(token, ids.get(name) as string));
  });

  // Aquí puede tener otro número: los códigos cambian con él.
  const { number, submissions } = await store.findOrCreate(key, copy.task.number);
  const moved = parseTaskCopy(raw, number);
  if (!moved) return no('ilegible');
  await store.remove(
    number,
    submissions.flatMap((s) => s.files),
  );
  // Sin `copy` hasta el final: si algo se corta, no se da por buena ni pisa la de Drive.
  await store.save(moved.task);
  for (const [name, bytes] of contents) {
    const change = isText(name) && number !== copy.task.number;
    const content = change ? recode(text.decode(bytes), copy.task.number, number) : bytes;
    await store.write(number, recode(name, copy.task.number, number), content);
  }
  await corrections.replace(moved.task, moved.corrections);
  await store.save({ ...moved.task, copy: copy.id });
  return { ok: true, works: names.length };
}

export const saveCopy = (deps: CopyDeps, request: TaskRequest, replace: boolean): Promise<CopyResult> =>
  exclusive(request, () => withDrive(() => save(deps, request, replace)));
export const restoreCopy = (deps: CopyDeps, request: TaskRequest, replace: boolean): Promise<CopyResult> =>
  exclusive(request, () => withDrive(() => restore(deps, request, replace)));
