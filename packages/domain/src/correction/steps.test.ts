import { describe, expect, it } from 'vitest';
import { type CorrectionCounts, correctionProgress } from './steps';

const none: CorrectionCounts = {
  withWork: true,
  withoutWork: false,
  toDownload: 0,
  downloaded: 0,
  toReview: 0,
  toValidate: 0,
  validated: 0,
  passed: 0,
};
const progress = (change: Partial<CorrectionCounts>) => correctionProgress({ ...none, ...change });
const current = (change: Partial<CorrectionCounts>) => progress(change).current;
const open = (change: Partial<CorrectionCounts>) =>
  progress(change)
    .steps.filter((s) => s.open)
    .map((s) => s.id);

describe('correctionProgress', () => {
  it('goes back to the step where it was left', () => {
    expect(current({ toDownload: 3, withoutWork: true })).toBe('download');
    expect(current({ downloaded: 3, toValidate: 3 })).toBe('validate');
    expect(current({ downloaded: 3, toValidate: 1, validated: 2 })).toBe('validate');
    expect(current({ downloaded: 3, validated: 3, passed: 2 })).toBe('publish');
    expect(current({ downloaded: 3, validated: 3, passed: 3 })).toBe('publish');
  });

  it('what arrives later waits until what was started is finished', () => {
    const late = { toDownload: 1, downloaded: 3 };
    expect(current({ ...late, toValidate: 1, validated: 2 })).toBe('validate');
    expect(current({ ...late, validated: 3, passed: 2 })).toBe('publish');
    expect(current({ ...late, validated: 3, passed: 3 })).toBe('download');
  });

  it('with nothing to download, starts by validating', () => {
    expect(current({ withWork: false, withoutWork: true })).toBe('validate');
    expect(open({ withWork: false, withoutWork: true })).toEqual(['validate']);
  });

  it('with everything returned, starts by choosing what to download', () => {
    expect(current({})).toBe('download');
    expect(open({})).toEqual(['download']);
  });

  it('opens each step when there is something to do in it', () => {
    expect(open({ toDownload: 2, withoutWork: true })).toEqual(['download']);
    expect(open({ downloaded: 2, toValidate: 2 })).toEqual(['download', 'validate']);
    expect(open({ downloaded: 2, toValidate: 1, validated: 1 })).toEqual(['download', 'validate', 'publish']);
    // Se borraron los ficheros, pero no lo validado.
    expect(open({ toDownload: 2, validated: 1 })).toEqual(['download', 'validate', 'publish']);
  });

  it('waits for the teacher to confirm every note', () => {
    const waiting = { downloaded: 3, toReview: 1, toValidate: 3 };
    expect(current(waiting)).toBe('download');
    expect(open(waiting)).toEqual(['download']);
    expect(progress(waiting).toReview).toBe(1);
    expect(progress(waiting).steps[0]).toMatchObject({ done: 2, total: 3 });
    // Lo que ya estaba validado se puede seguir publicando.
    expect(open({ ...waiting, toValidate: 1, validated: 2 })).toEqual(['download', 'publish']);
    expect(current({ ...waiting, toReview: 0 })).toBe('validate');
  });

  it('counts how much of each step is done', () => {
    const { steps } = progress({ toDownload: 1, downloaded: 4, toValidate: 3, validated: 2, passed: 1 });
    expect(steps.map((s) => [s.id, s.done, s.total])).toEqual([
      ['download', 4, 5],
      ['validate', 2, 5],
      ['publish', 1, 5],
    ]);
  });
});
