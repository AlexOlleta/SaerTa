import { describe, expect, it } from 'vitest';
import { submissionSchema } from './classroom-schemas';

describe('submissionSchema', () => {
  const turnedInAt = (submissionHistory: unknown) =>
    submissionSchema.parse({ id: 'e', userId: '7', state: 'TURNED_IN', submissionHistory }).turnedInAt;
  const entry = (state: string, stateTimestamp: string) => ({ stateHistory: { state, stateTimestamp } });

  it('takes the last time it was turned in, in any order', () => {
    const history = [
      entry('CREATED', '2026-10-01T08:00:00Z'),
      entry('TURNED_IN', '2026-10-11T08:00:00Z'),
      entry('TURNED_IN', '2026-10-10T08:00:00Z'),
      { gradeHistory: { pointsEarned: 3 } },
      entry('RETURNED', '2026-10-12T08:00:00Z'),
    ];
    expect(turnedInAt(history)).toEqual(new Date('2026-10-11T08:00:00Z'));
  });

  it('takes the last change of the draft grade, not of the returned one', () => {
    const change = (gradeChangeType: string, gradeTimestamp: string) => ({
      gradeHistory: { gradeChangeType, gradeTimestamp },
    });
    const parsed = submissionSchema.parse({
      id: 'e',
      userId: '7',
      state: 'TURNED_IN',
      submissionHistory: [
        change('DRAFT_GRADE_POINTS_EARNED_CHANGE', '2026-10-12T08:00:00Z'),
        change('DRAFT_GRADE_POINTS_EARNED_CHANGE', '2026-10-11T08:00:00Z'),
        change('ASSIGNED_GRADE_POINTS_EARNED_CHANGE', '2026-10-13T08:00:00Z'),
        entry('TURNED_IN', '2026-10-14T08:00:00Z'),
      ],
    });
    expect(parsed.draftedAt).toEqual(new Date('2026-10-12T08:00:00Z'));
    expect(parsed.turnedInAt).toEqual(new Date('2026-10-14T08:00:00Z'));
  });

  it('a history that cannot be read does not hide the submission', () => {
    for (const history of [undefined, 'x', [{ stateHistory: { state: 'TURNED_IN' } }], [entry('TURNED_IN', 'ayer')]]) {
      expect(turnedInAt(history)).toBeNull();
    }
  });
});
