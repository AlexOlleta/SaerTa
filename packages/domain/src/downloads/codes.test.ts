import { describe, expect, it } from 'vitest';
import { pickCodes, recode, submissionCode, taskCode } from './codes';

describe('codes', () => {
  it('moves every code of a task to another number, and nothing else', () => {
    expect(recode('T01-A07-2.jpg', 1, 12)).toBe('T12-A07-2.jpg');
    expect(recode('[T01-A07] y T01-A120\nT01-A08', 1, 3)).toBe('[T03-A07] y T03-A120\nT03-A08');
    expect(recode('T01-A7 XT01-A07 T02-A07 T01', 1, 3)).toBe('T01-A7 XT01-A07 T02-A07 T01');
  });

  it('names tasks and submissions', () => {
    expect(taskCode(1)).toBe('T01');
    expect(submissionCode(12, 7)).toBe('T12-A07');
    expect(submissionCode(1, 120)).toBe('T01-A120');
  });

  it('follows the random source, not the order, and never repeats', () => {
    expect(pickCodes([], 3, () => 0)).toEqual([1, 2, 3]);
    expect(pickCodes([], 3, (max) => max - 1)).toEqual([99, 98, 97]);
    expect(pickCodes([1, 3], 2, () => 0)).toEqual([2, 4]);
  });

  it('uses every free number and grows only when needed', () => {
    const seen: number[] = [];
    const first = (max: number) => {
      seen.push(max);
      return max - 1;
    };
    expect(new Set(pickCodes([], 99, first)).size).toBe(99);
    expect(seen[0]).toBe(99);
    expect(pickCodes([5], 99, first)[0]).toBe(999);
  });
});
