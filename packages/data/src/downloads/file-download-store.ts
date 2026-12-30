import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { submissionCode, type TaskDownload, type TaskKey, taskCode } from '@saerta/domain';
import { z } from 'zod';
import { JsonFile } from '../json-file';

// Carpeta local de descargas (ADR 0008): los trabajos por un lado y la relación de códigos por otro.
export const PRIVATE_FOLDER = '_no-compartir';
const FILE_NAME = /^T\d{2,}-A\d{2,}(-\d+)?\.(md|txt|pdf|jpg|png|webp)$/;

export const storedTaskSchema = z.object({
  owner: z.string().min(1),
  courseId: z.string().min(1),
  workId: z.string().min(1),
  number: z.number().int().positive(),
  downloadedAt: z.iso.datetime().nullable(),
  submissions: z.array(
    z.object({
      submissionId: z.string().min(1),
      code: z.number().int().positive(),
      files: z.array(z.string().regex(FILE_NAME)),
      notes: z.array(z.string()),
      // Lo guardado antes de pedir la revisión no lo lleva.
      reviewed: z.array(z.string()).default([]),
    }),
  ),
  copy: z.string().optional(),
});
const indexSchema = z.object({ version: z.literal(1), tasks: z.array(storedTaskSchema) });
type Index = z.infer<typeof indexSchema>;

const same = (a: TaskKey, b: TaskKey) => a.owner === b.owner && a.courseId === b.courseId && a.workId === b.workId;

export function toDownload({ downloadedAt, submissions, ...task }: Index['tasks'][number]): TaskDownload {
  return {
    ...task,
    downloadedAt: downloadedAt ? new Date(downloadedAt) : null,
    submissions: submissions as TaskDownload['submissions'],
  };
}

export class FileDownloadStore {
  readonly #root: string;
  readonly #index: JsonFile<Index>;

  constructor(root: string) {
    this.#root = root;
    this.#index = new JsonFile(join(root, PRIVATE_FOLDER, 'codigos.json'), indexSchema, () => ({
      version: 1,
      tasks: [],
    }));
  }

  folder(task: number): string {
    return join(this.#root, 'entregas', taskCode(task));
  }

  async find(key: TaskKey): Promise<TaskDownload | null> {
    const task = (await this.#index.read()).tasks.find((t) => same(t, key));
    return task ? toDownload(task) : null;
  }

  /**
   * La tarea guardada o una nueva con el siguiente número, que nunca se reutiliza.
   * `wanted`: el que tenía en otro ordenador; se le da si aquí está libre.
   */
  findOrCreate(key: TaskKey, wanted?: number): Promise<TaskDownload> {
    return this.#index.change((index) => {
      let task = index.tasks.find((t) => same(t, key));
      if (!task) {
        const used = index.tasks.map((t) => t.number);
        const number = wanted && !used.includes(wanted) ? wanted : Math.max(0, ...used) + 1;
        const { owner, courseId, workId } = key;
        task = { owner, courseId, workId, number, downloadedAt: null, submissions: [] };
        index.tasks.push(task);
      }
      return toDownload(structuredClone(task));
    });
  }

  save(download: TaskDownload): Promise<void> {
    return this.#index.change((index) => {
      const at = index.tasks.findIndex((t) => same(t, download) && t.number === download.number);
      if (at < 0) throw new Error('descarga desconocida');
      const { downloadedAt } = download;
      index.tasks[at] = structuredClone({ ...download, downloadedAt: downloadedAt?.toISOString() ?? null });
    });
  }

  /** Marca avisos como revisados, o los desmarca. `false` si esa entrega no los tiene. */
  reviewNotes(key: TaskKey, code: string, notes: readonly string[], reviewed: boolean): Promise<boolean> {
    return this.#index.change((index) => {
      const task = index.tasks.find((t) => same(t, key));
      const row = task?.submissions.find((s) => submissionCode(task.number, s.code) === code);
      if (!row || notes.length === 0 || notes.some((n) => !row.notes.includes(n))) return false;
      row.reviewed = row.notes.filter((n) => (notes.includes(n) ? reviewed : row.reviewed.includes(n)));
      return true;
    });
  }

  #path(task: number, name: string): string {
    if (!FILE_NAME.test(name) || !name.startsWith(`${taskCode(task)}-`)) throw new Error('nombre no válido');
    return join(this.folder(task), name);
  }

  async write(task: number, name: string, content: string | Uint8Array): Promise<void> {
    const path = this.#path(task, name);
    await mkdir(this.folder(task), { recursive: true, mode: 0o700 });
    await writeFile(path, content, { mode: 0o600 });
  }

  /** `null` si ya no está: el docente puede haberlo borrado a mano. */
  async read(task: number, name: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const path = this.#path(task, name);
    try {
      return new Uint8Array(await readFile(path));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  /** Solo borra lo que creó la app; que ya no esté no es un error. */
  async remove(task: number, names: readonly string[]): Promise<void> {
    await Promise.all(names.map((name) => rm(this.#path(task, name), { force: true })));
  }
}
