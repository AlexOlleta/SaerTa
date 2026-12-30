import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type Correction,
  emptyCorrection,
  type Schedule,
  type TaskDownload,
  type TaskKey,
  taskCode,
} from '@saerta/domain';
import { z } from 'zod';
import { PRIVATE_FOLDER } from '../downloads/file-download-store';
import { JsonFile } from '../json-file';

// Correcciones en la carpeta privada, un fichero por tarea (ADR 0009). Sin nombres.
const date = z.iso.datetime().transform((value) => new Date(value));
const id = z.string().min(1);

const correctionSchema = z.object({
  submissionId: id,
  proposal: z
    .object({
      at: date,
      criteria: z.array(z.object({ criterionId: id, levelId: id.nullable(), reason: z.string() })),
      comment: z.string(),
      warning: z.string(),
    })
    .nullable(),
  validation: z
    .object({
      at: date,
      levels: z.array(
        z.object({
          criterionId: id,
          levelId: id.nullable(),
          points: z.number().nullable(),
          // Lo guardado antes de los puntos exactos no lo lleva.
          manualPoints: z.boolean().default(false),
        }),
      ),
      grade: z.number().nonnegative().nullable(),
      manualGrade: z.boolean(),
      comment: z.string(),
    })
    .nullable(),
  passedAt: date.nullable().default(null),
  published: z.object({ at: date, comment: z.string().nullable(), sure: z.boolean() }).nullable().default(null),
});
export const correctionFileSchema = z.object({
  version: z.literal(1),
  owner: id,
  courseId: id,
  workId: id,
  /** Instrucciones del docente para la IA, ya sin nombres. */
  guidance: z.string().default(''),
  corrections: z.array(correctionSchema),
  schedule: z
    .object({
      id: z.uuid(),
      at: date,
      choice: z.enum(['both', 'comment', 'grade']),
      items: z.array(z.object({ submissionId: id, key: id, version: id, comment: z.boolean().optional() })),
    })
    .nullable()
    .default(null),
});
type Content = z.infer<typeof correctionFileSchema>;
export type CorrectionContent = Content;

type Task = TaskKey & Pick<TaskDownload, 'number'>;

export class FileCorrectionStore {
  readonly #root: string;
  readonly #files = new Map<number, JsonFile<Content>>();

  constructor(root: string) {
    this.#root = root;
  }

  get #folder(): string {
    return join(this.#root, PRIVATE_FOLDER, 'correcciones');
  }

  #file(task: Task): JsonFile<Content> {
    let file = this.#files.get(task.number);
    if (!file) {
      const path = join(this.#folder, `${taskCode(task.number)}.json`);
      const { owner, courseId, workId } = task;
      file = new JsonFile(path, correctionFileSchema, () => ({
        version: 1,
        owner,
        courseId,
        workId,
        guidance: '',
        corrections: [],
        schedule: null,
      }));
      this.#files.set(task.number, file);
    }
    return file;
  }

  /** El número lo reparte `codigos.json`: si no casa con el fichero, no son sus correcciones. */
  #check(content: Content, { owner, courseId, workId }: Task): Content {
    if (content.owner !== owner || content.courseId !== courseId || content.workId !== workId) {
      throw new Error('correcciones de otra tarea');
    }
    return content;
  }

  /** Por identificador de entrega. */
  async read(task: Task): Promise<Map<string, Correction>> {
    const { corrections } = this.#check(await this.#file(task).read(), task);
    return new Map(corrections.map((c) => [c.submissionId, c]));
  }

  /** Cambia varias a la vez. `edit` recibe lo guardado, o una corrección vacía. */
  change(task: Task, submissionIds: readonly string[], edit: (current: Correction) => Correction): Promise<void> {
    return this.#file(task).change((content) => {
      const { corrections } = this.#check(content, task);
      for (const submissionId of submissionIds) {
        const at = corrections.findIndex((c) => c.submissionId === submissionId);
        const current = corrections[at] ?? emptyCorrection(submissionId);
        corrections.splice(at < 0 ? corrections.length : at, 1, edit(current));
      }
    });
  }

  async guidance(task: Task): Promise<string> {
    return this.#check(await this.#file(task).read(), task).guidance;
  }

  setGuidance(task: Task, guidance: string): Promise<void> {
    return this.#file(task).change((content) => {
      this.#check(content, task).guidance = guidance;
    });
  }

  async schedule(task: Task): Promise<Schedule | null> {
    return this.#check(await this.#file(task).read(), task).schedule;
  }

  setSchedule(task: Task, schedule: Schedule | null): Promise<void> {
    return this.#file(task).change((content) => {
      this.#check(content, task).schedule = schedule;
    });
  }

  /** Por su identificador, sin saber de qué tarea es. */
  async findSchedule(scheduleId: string): Promise<{ schedule: Schedule; corrections: Correction[] } | null> {
    const names = await readdir(this.#folder).catch(() => [] as string[]);
    for (const name of names.filter((n) => /^T\d+\.json$/.test(n))) {
      const file = new JsonFile<Content | null>(join(this.#folder, name), correctionFileSchema, () => null);
      const content = await file.read();
      if (content?.schedule?.id === scheduleId) return { schedule: content.schedule, corrections: content.corrections };
    }
    return null;
  }

  /** Todo lo de una tarea, para la copia de Drive. */
  async content(task: Task): Promise<Content> {
    return this.#check(await this.#file(task).read(), task);
  }

  /** Sustituye todo lo de la tarea por lo de una copia. */
  replace(task: Task, { corrections, guidance }: Content): Promise<void> {
    return this.#file(task).change((content) => {
      Object.assign(this.#check(content, task), { corrections, guidance, schedule: null });
    });
  }

  clear(task: Task): Promise<void> {
    return this.#file(task).change((content) => {
      this.#check(content, task).corrections = [];
      content.schedule = null;
      content.guidance = '';
    });
  }
}
