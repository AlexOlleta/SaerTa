import { describe, expect, it } from 'vitest';
import { extensionWorksSchema } from './extension';

const BASE = 'https://classroom.google.com';
const PATH = '/c/ODM3/a/ODI0/submissions/by-status/and-sort-last-name/student/Mjky';

describe('extensionWorksSchema', () => {
  const work = {
    key: 'ODM3/ODI0/Mjky',
    link: BASE + PATH,
    name: 'Alumno Demo',
    criteria: [{ id: '1', title: 'Contenido', points: 1.5, max: 2 }],
    grade: 1.5,
    maxPoints: 10,
  };
  const ok = (change: object) => extensionWorksSchema.safeParse([{ ...work, ...change }]).success;

  it('accepts a validated work and drops anything else it brings', () => {
    expect(extensionWorksSchema.parse([{ ...work, comment: 'privado' }])).toEqual([work]);
  });

  it('rejects a link that is not that submission, no name or odd points', () => {
    expect(ok({ link: 'https://x.test/' })).toBe(false);
    expect(ok({ key: 'ODM3/ODI0/otro' })).toBe(false);
    expect(ok({ name: ' ' })).toBe(false);
    expect(ok({ grade: -1 })).toBe(false);
    expect(ok({ criteria: [{ ...work.criteria[0], id: '' }] })).toBe(false);
    expect(extensionWorksSchema.safeParse([]).success).toBe(false);
    expect(extensionWorksSchema.safeParse(Array(501).fill(work)).success).toBe(false);
  });
});
