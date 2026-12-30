import { describe, expect, it } from 'vitest';
import type { Rubric } from '../classroom/classroom';
import { convertGrade, criterionMax, readPoints, rubricGrade } from './grade';

const level = (id: string, points: number | null) => ({ id, title: id, description: '', points });
const rubric: Rubric = {
  criteria: [
    { id: 'k1', title: 'A', description: '', levels: [level('a1', 0.1), level('a0', 0)] },
    { id: 'k2', title: 'B', description: '', levels: [level('b1', 0.2), level('b0', null)] },
  ],
};

describe('rubricGrade', () => {
  it('adds the points of the chosen levels, without decimals of more', () => {
    expect(rubricGrade(rubric, { k1: 'a1', k2: 'b1' })).toBe(0.3);
    expect(rubricGrade(rubric, { k1: 'a0', k2: 'b1' })).toBe(0.2);
  });

  it('is null when anything is missing, never a partial sum', () => {
    expect(rubricGrade(rubric, { k1: 'a1' })).toBeNull();
    expect(rubricGrade(rubric, { k1: 'a1', k2: null })).toBeNull();
    // Un nivel de otro criterio no vale.
    expect(rubricGrade(rubric, { k1: 'b1', k2: 'b1' })).toBeNull();
    expect(rubricGrade(rubric, { k1: 'a1', k2: 'b0' })).toBeNull();
    expect(rubricGrade({ criteria: [] }, {})).toBeNull();
  });

  it('exact points win over the level, with or without one, and zero counts', () => {
    expect(rubricGrade(rubric, { k1: 'a1', k2: 'b1' }, { k1: 0.05 })).toBe(0.25);
    expect(rubricGrade(rubric, { k2: 'b1' }, { k1: 0 })).toBe(0.2);
    expect(rubricGrade(rubric, { k1: 'a1', k2: 'b0' }, { k2: 0.15 })).toBe(0.25);
    expect(rubricGrade(rubric, { k1: 'a1', k2: 'b1' }, { k1: null })).toBe(0.3);
  });
});

describe('convertGrade', () => {
  it('puts the sum of the rubric in the points of the task', () => {
    expect(convertGrade(12, 15, 10)).toBe(8);
    expect(convertGrade(11, 15, 10)).toBe(7.33);
    expect(convertGrade(5, 15, 10)).toBe(3.33);
    expect(convertGrade(10, 15, 10)).toBe(6.67);
    expect(convertGrade(3, 4, 100)).toBe(75);
    expect(convertGrade(2.01, 10, 5)).toBe(1.01);
  });

  it('changes nothing when both are worth the same, and keeps both ends', () => {
    for (const sum of [0, 0.1, 6.25, 7.75, 10]) expect(convertGrade(sum, 10, 10)).toBe(sum);
    expect(convertGrade(0, 15, 10)).toBe(0);
    expect(convertGrade(15, 15, 10)).toBe(10);
  });

  it('is null when the rubric is worth nothing', () => {
    expect(convertGrade(0, 0, 10)).toBeNull();
  });
});

describe('criterionMax', () => {
  it('is the highest level, or null without points', () => {
    const criterion = { id: 'k', title: '', description: '' };
    expect(criterionMax({ ...criterion, levels: [level('a', 1), level('b', 3), level('c', null)] })).toBe(3);
    expect(criterionMax({ ...criterion, levels: [level('a', null)] })).toBeNull();
    expect(criterionMax({ ...criterion, levels: [] })).toBeNull();
  });
});

describe('readPoints', () => {
  it('reads what a teacher would write', () => {
    expect(readPoints(' 1,5 ', 3)).toBe(1.5);
    expect(readPoints('1.25', 3)).toBe(1.25);
    expect(readPoints('0', 3)).toBe(0);
    expect(readPoints('3', 3)).toBe(3);
    expect(readPoints('1000', 1000)).toBe(1000);
    expect(readPoints('  ', 3)).toBeNull();
    expect(readPoints('', null)).toBeNull();
  });

  it.each(['3,01', '-1', 'dos', '1,234', '1,', ',5', '1e1', '01234', '1 5', 'x1', '1x'])('rejects %s', (typed) => {
    expect(readPoints(typed, 3)).toBeUndefined();
  });

  it('rejects any number where there are no points', () => {
    expect(readPoints('1', null)).toBeUndefined();
  });
});
