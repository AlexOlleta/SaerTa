import { describe, expect, it } from 'vitest';
import { generateTeachers } from './teachers';

const options = { seed: 2026, domain: 'centro.test' };

describe('generateTeachers', () => {
  it('gives the same teachers for the same seed and others for another', () => {
    expect(generateTeachers(options)).toEqual(generateTeachers(options));
    expect(generateTeachers({ ...options, seed: 7 })).not.toEqual(generateTeachers(options));
  });

  it('gives unique ids and plain ASCII emails of the given domain', () => {
    // Muchos docentes, para que se repitan nombres y salgan tildes, eñes y apóstrofos.
    const teachers = generateTeachers({ ...options, count: 300 });
    expect(new Set(teachers.map((t) => t.id)).size).toBe(300);
    expect(new Set(teachers.map((t) => t.email)).size).toBe(300);
    for (const { email } of teachers) expect(email).toMatch(/^[a-z]+(\.[a-z]+)+\d+@centro\.test$/);
  });

  it('refuses a domain that could be real', () => {
    expect(() => generateTeachers({ ...options, domain: 'centro.es' })).toThrow(/\.test/);
  });
});
