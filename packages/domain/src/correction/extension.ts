// Lo que la app entrega a la extensión de Chrome (docs/specs/fase-4.md, 4b). Para publicar y devolver, `sending.ts`.
import { z } from 'zod';
import { submissionKey } from '../classroom/submission-key';

export const points = z.number().nonnegative();
export const extensionCriterionSchema = z.object({ id: z.string().min(1), title: z.string(), points, max: points });
export const extensionWorkSchema = z
  .object({
    key: z.string(),
    link: z.string(),
    name: z.string().trim().min(1),
    criteria: z.array(extensionCriterionSchema),
    grade: points,
    maxPoints: points,
  })
  .refine((w) => submissionKey(w.link) === w.key);
export type ExtensionWork = z.infer<typeof extensionWorkSchema>;
export const extensionWorksSchema = z.array(extensionWorkSchema).min(1).max(500);
