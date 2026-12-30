import { describe, expect, it } from 'vitest';
import { formatDateTime, formatNumber } from './format';

describe('format', () => {
  it('shows dates in Madrid time, in summer and winter', () => {
    expect(formatDateTime(new Date('2026-10-09T21:59:00Z'))).toMatch(/9 oct 2026.*23:59/);
    expect(formatDateTime(new Date('2026-12-09T23:30:00Z'))).toMatch(/10 dic 2026.*0?0:30/);
    expect(formatDateTime(null)).toBeNull();
  });

  it('shows numbers with a decimal comma', () => {
    expect(formatNumber(7.5)).toBe('7,5');
    expect(formatNumber(10)).toBe('10');
  });
});
