// Aparte, sin Zod: también va en la página de Classroom, con la extensión.
const SUBMISSION = /^(?:\/u\/\d+)?\/c\/([\w=-]+)\/[a-z]+\/([\w=-]+)\/submissions\/(?:[\w-]+\/)*student\/([\w=-]+)\/?$/;

/** Clase, tarea y alumno de la página de una entrega. `null` si la dirección es de otra cosa. */
export function submissionKey(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const { origin, pathname } = new URL(address);
  if (origin !== 'https://classroom.google.com') return null;
  return SUBMISSION.exec(pathname)?.slice(1).join('/') ?? null;
}
