import type { Student } from '../classroom/classroom';

// El nombre de pila en un comentario. En disco no se guarda: va esta marca (ADR 0009).
export const NAME_MARK = '[nombre]';

/** El nombre sin los apellidos. Si no se pueden separar, entero. */
export function givenName({ fullName, familyName }: Pick<Student, 'fullName' | 'familyName'>): string {
  const [full, family] = [fullName.trim(), familyName.trim()];
  const given = family && full.endsWith(` ${family}`) ? full.slice(0, -family.length).trim() : full;
  return given || full;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Para guardar: la marca en vez del nombre, solo si es la palabra entera. */
export function hideName(comment: string, name: string | null): string {
  if (!name) return comment;
  const whole = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{M}\\p{N}])`, 'gu');
  return comment.replace(whole, () => NAME_MARK);
}

/** Para enseñar o enviar: el nombre en vez de la marca. */
export const showName = (comment: string, name: string | null): string =>
  name ? comment.replaceAll(NAME_MARK, () => name) : comment;
