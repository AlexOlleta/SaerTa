import { describe, expect, it } from 'vitest';
import { createRandom, shuffled } from './random';

const take = <T>(n: number, f: () => T): T[] => Array.from({ length: n }, () => f());

describe('createRandom', () => {
  it('returns the same sequence for the same seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect(take(20, a.next)).toEqual(take(20, b.next));
  });

  it('returns different sequences for different seeds', () => {
    expect(take(5, createRandom(1).next)).not.toEqual(take(5, createRandom(2).next));
  });

  it('produces floats in [0, 1)', () => {
    const values = take(1000, createRandom(7).next);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('produces integers within inclusive bounds and reaches both ends', () => {
    const random = createRandom(3);
    const values = take(500, () => random.int(1, 6));
    expect(values.every((v) => Number.isInteger(v) && v >= 1 && v <= 6)).toBe(true);
    expect(new Set(values)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });

  it('rejects invalid integer bounds', () => {
    const random = createRandom(3);
    expect(() => random.int(5, 1)).toThrow(RangeError);
    expect(() => random.int(0.5, 2)).toThrow(RangeError);
  });

  it('picks items from a list and rejects an empty one', () => {
    const random = createRandom(9);
    const items = ['a', 'b', 'c'] as const;
    const picked = take(100, () => random.pick(items));
    expect(new Set(picked)).toEqual(new Set(items));
    expect(() => random.pick([])).toThrow(RangeError);
  });

  it('rejects a seed that is not a safe integer', () => {
    expect(() => createRandom(1.5)).toThrow(RangeError);
    expect(() => createRandom(Number.NaN)).toThrow(RangeError);
  });
});

describe('shuffled', () => {
  it('returns a reordered copy with the same items and leaves the input untouched', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const result = shuffled(createRandom(4), items);
    expect(result).not.toBe(items);
    expect(result).not.toEqual(items);
    expect([...result].sort((a, b) => a - b)).toEqual(items);
    expect(items).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('is reproducible and handles empty lists', () => {
    expect(shuffled(createRandom(4), [1, 2, 3, 4, 5])).toEqual(shuffled(createRandom(4), [1, 2, 3, 4, 5]));
    expect(shuffled(createRandom(4), [])).toEqual([]);
  });
});

describe('chance', () => {
  it('is true about as often as the probability says, and never or always at the ends', () => {
    const random = createRandom(8);
    const hits = take(2000, () => random.chance(0.25)).filter(Boolean).length;
    expect(hits).toBeGreaterThan(400);
    expect(hits).toBeLessThan(600);
    expect(take(50, () => random.chance(0)).some(Boolean)).toBe(false);
    expect(take(50, () => random.chance(1)).every(Boolean)).toBe(true);
  });
});
