import { FEMALE_NAMES, MALE_NAMES, SURNAMES } from './names';
import { createRandom } from './random';

export interface FixtureTeacher {
  id: string;
  name: string;
  email: string;
}

export interface TeacherOptions {
  seed: number;
  /** Siempre un dominio reservado `.test`: ninguna cuenta real lo tiene. */
  domain: string;
  count?: number;
}

const GIVEN_NAMES = [...FEMALE_NAMES, ...MALE_NAMES];

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f']/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '.');

/** Docentes inventados y reproducibles. El número del correo evita que se repita. */
export function generateTeachers({ seed, domain, count = 4 }: TeacherOptions): FixtureTeacher[] {
  if (!domain.endsWith('.test')) throw new Error('Los datos inventados solo usan dominios .test');
  const random = createRandom(seed);
  return Array.from({ length: count }, (_, index) => {
    const given = random.pick(GIVEN_NAMES);
    const surname = random.pick(SURNAMES);
    return {
      id: `docente-${index + 1}`,
      name: `${given} ${surname} ${random.pick(SURNAMES)}`,
      email: `${slug(given)}.${slug(surname)}${index + 1}@${domain}`,
    };
  });
}
