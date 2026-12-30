import { describe, expect, it } from 'vitest';
import {
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_MAX_AGE_MS,
  SESSION_TOUCH_INTERVAL_MS,
  sessionExpiresAt,
  sessionStatus,
  shouldTouch,
} from './session-policy';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const start = new Date('2026-10-01T08:00:00Z');
const at = (ms: number) => new Date(start.getTime() + ms);

describe('session limits', () => {
  it('are 12 h absolute, 2 h idle and a touch every 5 min', () => {
    expect(SESSION_MAX_AGE_MS).toBe(12 * HOUR);
    expect(SESSION_IDLE_TIMEOUT_MS).toBe(2 * HOUR);
    expect(SESSION_TOUCH_INTERVAL_MS).toBe(5 * MINUTE);
  });
});

describe('sessionStatus', () => {
  it('is active right after login', () => {
    expect(sessionStatus({ createdAt: start, lastSeenAt: start }, start)).toBe('active');
  });

  it('expires after 2 h without activity', () => {
    const session = { createdAt: start, lastSeenAt: start };
    expect(sessionStatus(session, at(2 * HOUR - 1))).toBe('active');
    expect(sessionStatus(session, at(2 * HOUR))).toBe('expired_idle');
  });

  it('expires after 12 h even with continuous activity', () => {
    const session = { createdAt: start, lastSeenAt: at(12 * HOUR - MINUTE) };
    expect(sessionStatus(session, at(12 * HOUR - 1))).toBe('active');
    expect(sessionStatus(session, at(12 * HOUR))).toBe('expired_absolute');
  });

  it('reports the absolute limit first when both apply', () => {
    expect(sessionStatus({ createdAt: start, lastSeenAt: start }, at(13 * HOUR))).toBe('expired_absolute');
  });
});

describe('shouldTouch', () => {
  it('only refreshes the activity every 5 min', () => {
    const session = { createdAt: start, lastSeenAt: start };
    expect(shouldTouch(session, at(5 * MINUTE - 1))).toBe(false);
    expect(shouldTouch(session, at(5 * MINUTE))).toBe(true);
  });
});

describe('sessionExpiresAt', () => {
  it('is the idle limit while it comes first', () => {
    expect(sessionExpiresAt({ createdAt: start, lastSeenAt: at(HOUR) })).toEqual(at(3 * HOUR));
  });

  it('is the absolute limit near the end of the day', () => {
    expect(sessionExpiresAt({ createdAt: start, lastSeenAt: at(11 * HOUR) })).toEqual(at(12 * HOUR));
  });
});
