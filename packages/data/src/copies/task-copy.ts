import { recode, type TaskDownload } from '@saerta/domain';
import { z } from 'zod';
import { type CorrectionContent, correctionFileSchema } from '../corrections/file-correction-store';
import { storedTaskSchema, toDownload } from '../downloads/file-download-store';

// Lo que va en la copia de Drive además de los trabajos (ADR 0015): códigos y correcciones, sin nombres.
const copySchema = z.object({
  version: z.literal(1),
  id: z.uuid(),
  task: storedTaskSchema,
  corrections: correctionFileSchema,
});
export interface TaskCopy {
  id: string;
  task: TaskDownload;
  corrections: CorrectionContent;
}

/** Sin el envío programado: con dos ordenadores saldría dos veces. */
export const serializeTaskCopy = ({ id, task, corrections }: TaskCopy): string =>
  JSON.stringify({ version: 1, id, task, corrections: { ...corrections, schedule: null } }, null, 2);

/** `null` si no es una copia válida. `number`: el que tendrá la tarea aquí, si no es el suyo. */
export function parseTaskCopy(raw: string, number?: number): TaskCopy | null {
  let content: unknown;
  try {
    content = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = copySchema.safeParse(content);
  if (!parsed.success) return null;
  const { id, task, corrections } = parsed.data;
  if (number !== undefined && number !== task.number) {
    const move = (_key: string, value: unknown) =>
      typeof value === 'string' ? recode(value, task.number, number) : value;
    const moved = copySchema.parse(JSON.parse(raw, move));
    return parseTaskCopy(JSON.stringify({ ...moved, task: { ...moved.task, number } }));
  }
  return { id, task: toDownload(task), corrections: { ...corrections, schedule: null } };
}
