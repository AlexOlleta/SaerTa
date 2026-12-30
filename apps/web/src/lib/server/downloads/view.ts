// El visor de un trabajo descargado (docs/specs/fase-2.md): lo guardado en el ordenador, no lo de Drive.
import type { FileDownloadStore } from '@saerta/data';
import { type Block, readMarkdown } from '@saerta/files';
import type { ClassroomClient } from '@saerta/integrations';
import { loadTaskRows, type TaskRequest } from './page';

export const MAX_SHOWN = 200_000;
const MEDIA_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};
export const mediaType = (name: string) => MEDIA_TYPES[name.slice(name.lastIndexOf('.') + 1)] ?? null;

export type ViewedFile = { name: string } & (
  | { kind: 'document'; blocks: Block[]; cut: boolean }
  | { kind: 'text'; text: string; cut: boolean }
  | { kind: 'image' | 'pdf' | 'missing' }
);

interface Deps {
  classroom: ClassroomClient;
  store: FileDownloadStore;
  now: () => Date;
}

export async function viewFile(store: FileDownloadStore, task: number, name: string): Promise<ViewedFile> {
  const bytes = await store.read(task, name);
  if (!bytes) return { name, kind: 'missing' };
  const type = mediaType(name);
  if (type) return { name, kind: type === 'application/pdf' ? 'pdf' : 'image' };
  const all = new TextDecoder().decode(bytes);
  const text = all.slice(0, MAX_SHOWN);
  const cut = text.length < all.length;
  return name.endsWith('.md')
    ? { name, kind: 'document', blocks: readMarkdown(text), cut }
    : { name, kind: 'text', text, cut };
}

/**
 * `null` si no hay ningún trabajo descargado con ese código. `onlyNotes`: se pasa solo por los que tienen
 * algún aviso; si este no lo tiene, por todos.
 */
export async function loadWorkView(deps: Deps, request: TaskRequest, code: string, onlyNotes = false) {
  const { course, work, task, rows } = await loadTaskRows(deps, request);
  const all = rows.filter((r) => r.files.length > 0);
  const row = all.find((r) => r.code === code);
  if (!task || !row) return null;
  const noted = all.filter((r) => r.notes.length > 0);
  const filtered = onlyNotes && noted.includes(row);
  const works = filtered ? noted : all;
  const at = works.indexOf(row);
  return {
    course,
    work: { id: work.id, title: work.title },
    code,
    name: row.name,
    notes: row.notes,
    reviewed: row.reviewed,
    link: row.link,
    originals: row.originals,
    files: await Promise.all(row.files.map((name) => viewFile(deps.store, task.number, name))),
    onlyNotes: filtered,
    position: at + 1,
    total: works.length,
    all: all.length,
    noted: noted.length,
    /** Por dónde seguir al elegir solo los que tienen aviso. */
    nearestNoted:
      (noted.includes(row) ? row : (all.slice(all.indexOf(row)).find((r) => noted.includes(r)) ?? noted[0]))?.code ??
      null,
    previous: works[at - 1]?.code ?? null,
    next: works[at + 1]?.code ?? null,
  };
}

/** Una foto o un PDF de ese trabajo; `null` si no es suyo, ya no está o es texto. */
export async function readWorkFile(
  { classroom, store }: Pick<Deps, 'classroom' | 'store'>,
  { accessToken, owner, courseId, workId }: TaskRequest,
  code: string,
  name: string,
): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  // Google confirma que sigue siendo docente de la clase.
  const course = await classroom.getCourse(accessToken, courseId);
  const task = await store.find({ owner, courseId: course.id, workId });
  const type = mediaType(name);
  const own = name.startsWith(`${code}.`) || name.startsWith(`${code}-`);
  if (!task || !type || !own || !task.submissions.some((s) => s.files.includes(name))) return null;
  const bytes = await store.read(task.number, name);
  return bytes && { type, bytes };
}
