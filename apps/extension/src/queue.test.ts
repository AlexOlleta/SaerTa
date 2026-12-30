import { expect, it } from 'vitest';
import { find, markDone, markSeen, type Queue } from './queue';

const work = (key: string) => ({ key, link: `l-${key}`, name: `n-${key}`, criteria: [], grade: 1, maxPoints: 10 });
const queue: Queue = { works: ['a', 'b', 'c'].map(work), done: [], seen: [], tabId: 1, url: '', sentAt: 5 };

it('gives only the work of that page', () => {
  const next = { name: 'n-c', link: 'l-c' };
  expect(find(queue, 'b')).toEqual({ sentAt: 5, work: work('b'), done: false, next, skipped: null });
  expect(find(queue, 'otra')).toBeNull();
});

it('goes on to the next one not filled, back to the start, until none is left', () => {
  const two = markDone(markDone(queue, 'c'), 'c');
  expect(two.done).toEqual(['c']);
  expect(find(two, 'b')?.next?.name).toBe('n-a');
  expect(find(two, 'c')?.done).toBe(true);
  const all = markDone(markDone(two, 'a'), 'b');
  expect(find(all, 'b')?.next).toBeNull();
});

it('knows when all have been seen, and how many were skipped', () => {
  const one = markSeen(markSeen(queue, 'a'), 'a');
  expect(one.seen).toEqual(['a']);
  expect(find(one, 'b')?.skipped).toBeNull();
  // El que se tiene delante ya cuenta.
  expect(find(markDone(one, 'b'), 'c')?.skipped).toBe(2);
  expect(find(markSeen(markSeen(one, 'b'), 'c'), 'a')).toMatchObject({ skipped: 3, next: { name: 'n-b' } });
  expect(find(['a', 'b', 'c'].reduce(markDone, queue), 'c')).toMatchObject({ skipped: 0, next: null });
});
