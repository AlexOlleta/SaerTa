import { describe, expect, it } from 'vitest';
import { announcedGrade, type PageState, plan, readMax, readNumber, sameStudent, writeNumber } from './plan';

const work = {
  key: 'c/t/a',
  link: '',
  name: 'Alumno Demo',
  criteria: [
    { id: '904', title: 'Puntualidad', points: 1.5, max: 2 },
    { id: '905', title: 'Aciertos', points: 6.25, max: 8 },
  ],
  grade: 7.75,
  maxPoints: 10,
};
// Como en Classroom: el código va en base64 y el orden puede ser otro.
const page = (change: Partial<PageState> = {}): PageState => ({
  criteria: [
    { id: btoa('905'), title: 'Aciertos', value: null, max: 8 },
    { id: btoa('904'), title: 'Puntualidad', value: null, max: 2 },
  ],
  grade: { value: null, max: 10 },
  ...change,
});
const [hits, onTime] = page().criteria as [PageState['criteria'][number], PageState['criteria'][number]];

describe('plan', () => {
  it('finds each criterion by its code, not by its place', () => {
    expect(plan(work, page())).toEqual({
      ok: true,
      criteria: [
        { at: 1, points: 1.5 },
        { at: 0, points: 6.25 },
      ],
      grade: 7.75,
      replaces: false,
      same: false,
    });
  });

  it('falls back to the title only when there is no doubt', () => {
    const renamed = [{ ...hits, id: '%' }, onTime];
    expect(plan(work, page({ criteria: renamed }))).toMatchObject({ ok: true, criteria: [{ at: 1 }, { at: 0 }] });
    expect(plan(work, page({ criteria: [...renamed, { ...hits, id: 'zz' }] }))).toEqual({
      ok: false,
      reason: 'criteria',
    });
  });

  it('trusts the code over the title, plain or in base64', () => {
    const swapped = [
      { ...hits, title: 'Puntualidad' },
      { ...onTime, title: 'Aciertos' },
    ];
    const places = { ok: true, criteria: [{ at: 1 }, { at: 0 }] };
    expect(plan(work, page({ criteria: swapped }))).toMatchObject(places);
    const plain = swapped.map((c) => ({ ...c, id: atob(c.id) }));
    expect(plan(work, page({ criteria: plain }))).toMatchObject(places);
  });

  it('ignores the spaces around a title', () => {
    const spaced = [{ ...hits, id: '%', title: ' Aciertos ' }, onTime];
    expect(plan(work, page({ criteria: spaced }))).toMatchObject({ ok: true, criteria: [{ at: 1 }, { at: 0 }] });
    const criteria = work.criteria.map((c) => ({ ...c, title: ` ${c.title} ` }));
    const renamed = [{ ...hits, id: '%' }, onTime];
    expect(plan({ ...work, criteria }, page({ criteria: renamed }))).toMatchObject({ ok: true });
  });

  it('forgives a rounding error but not half a hundredth', () => {
    const almost = { ...work, criteria: [], grade: 0.1 + 0.2 };
    const at = (value: number) => page({ criteria: [], grade: { value, max: 10 } });
    expect(plan(almost, at(0.3))).toMatchObject({ same: true, replaces: false });
    expect(plan(almost, at(0.31))).toMatchObject({ same: false, replaces: true });
    expect(plan(almost, at(0.29))).toMatchObject({ same: false, replaces: true });
    expect(plan({ ...almost, grade: 0.005 }, at(0))).toMatchObject({ same: false });
    // Vacío no es lo mismo que un cero.
    expect(plan({ ...almost, grade: 0 }, page({ criteria: [] }))).toMatchObject({ same: false, replaces: false });
  });

  it('stops if a criterion is missing, is used twice or any maximum differs', () => {
    expect(plan(work, page({ criteria: [onTime] }))).toEqual({ ok: false, reason: 'criteria' });
    const twice = { ...work, criteria: [work.criteria[0], work.criteria[0]] as typeof work.criteria };
    expect(plan(twice, page())).toEqual({ ok: false, reason: 'criteria' });
    expect(plan(work, page({ criteria: [{ ...hits, max: 5 }, onTime] }))).toEqual({ ok: false, reason: 'max' });
    expect(plan(work, page({ criteria: [{ ...hits, max: null }, onTime] }))).toEqual({ ok: false, reason: 'max' });
    expect(plan(work, page({ grade: { value: null, max: 100 } }))).toEqual({ ok: false, reason: 'max' });
  });

  it('warns before replacing something different, and knows when nothing is left to do', () => {
    const filled = [
      { ...hits, value: 6.25 },
      { ...onTime, value: 1.5 },
    ];
    expect(plan(work, page({ criteria: filled }))).toMatchObject({ replaces: false, same: false });
    expect(plan(work, page({ criteria: filled, grade: { value: 7.75, max: 10 } }))).toMatchObject({
      replaces: false,
      same: true,
    });
    expect(plan(work, page({ criteria: filled, grade: { value: 7, max: 10 } }))).toMatchObject({
      replaces: true,
      same: false,
    });
    const other = page({ criteria: [{ ...hits, value: 0 }, onTime], grade: { value: 7.75, max: 10 } });
    expect(plan(work, other)).toMatchObject({ replaces: true, same: false });
  });

  it('works without a rubric', () => {
    expect(plan({ ...work, criteria: [] }, page({ criteria: [] }))).toMatchObject({
      ok: true,
      criteria: [],
      grade: 7.75,
    });
  });
});

it('knows the student of the page by the code in the address', () => {
  expect(sameStudent(btoa('29244914090Z'), '29244914090')).toBe(true);
  expect(sameStudent('a-1', 'a-1')).toBe(true);
  expect(sameStudent(btoa('29244914090Z'), '2924491409')).toBe(false);
  expect(sameStudent(btoa('29244914090Z'), '29244914091')).toBe(false);
  expect(sameStudent('', '')).toBe(false);
});

it('reads the grade Classroom announces, not a number in the name', () => {
  const read = (label: string) => announcedGrade(label, 'Alumno Demo 1');
  expect(read('Alumno Demo 1: 10 de 10')).toBe(10);
  expect(read('Alumno Demo 1')).toBeNull();
  expect(read('Alumno Demo 1: 7,75 de 10')).toBe(7.75);
  expect(read('Alumno Demo 1: 0 de 10')).toBe(0);
  expect(read('Alumno Demo 12: 7 de 10')).toBeNull();
  expect(read('Alumno Demo 1: sin nota')).toBeNull();
});

it('reads and writes numbers as the page shows them', () => {
  expect(['1,5', ' 6.25 ', '10', '', '-1', '1,5,2', '7,', 'x'].map(readNumber)).toEqual([
    1.5,
    6.25,
    10,
    null,
    null,
    null,
    null,
    null,
  ]);
  expect(['/10', 'No devueltos /  2,55', '10', ''].map(readMax)).toEqual([10, 2.55, null, null]);
  expect([
    writeNumber(6.25, 'es'),
    writeNumber(6.25, 'en'),
    writeNumber(1000, 'es'),
    writeNumber(0.1 + 0.2, ''),
  ]).toEqual(['6,25', '6.25', '1000', '0,3']);
});
