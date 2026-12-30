import { describe, expect, it } from 'vitest';
import { delayText, punctuality } from './punctuality';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('delayText', () => {
  it.each([
    [1, '1 min'],
    [59 * MINUTE, '59 min'],
    [HOUR, '1 h'],
    [2 * HOUR + MINUTE, '2 h y 1 min'],
    [11 * HOUR + 40 * MINUTE, '11 h y 40 min'],
    [DAY - 1, '23 h y 59 min'],
    [DAY, '1 día'],
    [DAY + 59 * MINUTE, '1 día'],
    [2 * DAY + 3 * HOUR + 20 * MINUTE, '2 días y 3 h'],
    [30 * DAY + HOUR, '30 días y 1 h'],
  ])('%i ms → %s', (delay, text) => expect(delayText(delay)).toBe(text));
});

describe('punctuality', () => {
  const dueAt = new Date('2026-10-16T21:00:00Z');
  const after = new Date('2026-10-17T21:00:00Z');

  it('says how late it was', () => {
    expect(punctuality({ dueAt }, { late: true, turnedInAt: after })).toEqual({ status: 'late', delay: '1 día' });
  });

  it('trusts Classroom about being late, and does not invent how much', () => {
    expect(punctuality({ dueAt }, { late: false, turnedInAt: after })).toEqual({ status: 'onTime' });
    expect(punctuality({ dueAt }, { late: true, turnedInAt: dueAt })).toEqual({ status: 'late', delay: null });
    expect(punctuality({ dueAt }, { late: true, turnedInAt: null })).toEqual({ status: 'late', delay: null });
    expect(punctuality({ dueAt: null }, { late: true, turnedInAt: after })).toEqual({ status: 'late', delay: null });
  });

  it('knows when there is no due date', () => {
    expect(punctuality({ dueAt: null }, { late: false, turnedInAt: after })).toEqual({ status: 'noDueDate' });
  });
});
