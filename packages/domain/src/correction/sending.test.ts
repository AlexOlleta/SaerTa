import { describe, expect, it } from 'vitest';
import type { Match } from './compare';
import { emptyCorrection } from './correction';
import { commentState, gradeState, phaseOf, type Sendable, shipmentsSchema, shipping, shownComment } from './sending';

const at = new Date('2026-10-20T08:00:00Z');
const base: Sendable = { comment: 'ready', grade: 'ready', resubmitted: false };
const ship = (change: Partial<Sendable>, choice: 'both' | 'comment' | 'grade' = 'both') =>
  shipping({ ...base, ...change }, choice);
const no = (reason: string) => ({ ok: false, reason });
const yes = (comment: boolean, grade: boolean) => ({ ok: true, comment, grade });

describe('shipping', () => {
  it('each one gets what they have', () => {
    expect(ship({})).toEqual(yes(true, true));
    for (const comment of ['none', 'sent', 'passed'] as const) expect(ship({ comment })).toEqual(yes(false, true));
    for (const grade of ['none', 'returned'] as const) {
      expect(ship({ grade })).toEqual(yes(true, false));
      expect(ship({ comment: 'none', grade })).toEqual(no('nothing'));
      expect(ship({ grade }, 'grade')).toEqual(no('nothing'));
    }
  });

  it('only what was chosen, and the rest does not get in the way', () => {
    expect(ship({}, 'comment')).toEqual(yes(true, false));
    expect(ship({}, 'grade')).toEqual(yes(false, true));
    expect(ship({ grade: 'unplaced' }, 'comment')).toEqual(yes(true, false));
    expect(ship({ comment: 'doubt' }, 'grade')).toEqual(yes(false, true));
    expect(ship({ comment: 'none' }, 'comment')).toEqual(no('nothing'));
  });

  it('never half of it', () => {
    expect(ship({ grade: 'unplaced' })).toEqual(no('unplaced'));
    expect(ship({ grade: 'unplaced' }, 'grade')).toEqual(no('unplaced'));
    expect(ship({ comment: 'doubt' })).toEqual(no('doubt'));
    expect(ship({ comment: 'doubt' }, 'comment')).toEqual(no('doubt'));
    expect(ship({ resubmitted: true })).toEqual(no('resubmitted'));
    expect(ship({ resubmitted: true, comment: 'none', grade: 'none' })).toEqual(no('nothing'));
  });
});

it('a comment goes out once, and again only if it is another one', () => {
  const validation = { at, levels: [], grade: null, manualGrade: false, comment: 'Bien' };
  const state = (change: object) => commentState({ ...emptyCorrection('s1'), validation, ...change });
  expect(state({})).toBe('ready');
  expect(state({ validation: null })).toBe('none');
  // Lo que el docente llevó él no se envía otra vez, salvo que lo vuelva a validar.
  expect(state({ passedAt: at })).toBe('passed');
  expect(state({ passedAt: new Date(at.getTime() - 1) })).toBe('ready');
  expect(state({ passedAt: at, published: { at, comment: null, sure: false } })).toBe('doubt');
  expect(state({ validation: { ...validation, comment: '' } })).toBe('none');
  expect(state({ published: { at, comment: 'Bien', sure: true } })).toBe('sent');
  expect(state({ published: { at, comment: 'Otro', sure: true } })).toBe('ready');
  expect(state({ published: { at, comment: null, sure: true } })).toBe('ready');
  expect(state({ published: { at, comment: null, sure: false } })).toBe('doubt');
});

it('a grade can be returned only if Classroom has exactly what was validated', () => {
  const work = { grade: 7, returned: false, clear: true, matches: ['same' as const, 'same' as const] };
  expect(gradeState(work)).toBe('ready');
  expect(gradeState({ ...work, grade: null })).toBe('none');
  expect(gradeState({ ...work, returned: true })).toBe('returned');
  expect(gradeState({ ...work, clear: false })).toBe('unplaced');
  expect(gradeState({ ...work, matches: ['same', 'missing'] })).toBe('unplaced');
});

describe('shipmentsSchema', () => {
  const shipment = {
    key: 'ODM3/ODI0/Mjky',
    link: 'https://classroom.google.com/c/ODM3/a/ODI0/submissions/by-status/and-sort-last-name/student/Mjky',
    name: 'Alumno Demo',
    version: 'v1',
    turnedIn: true,
    comment: 'Bien',
    grade: { criteria: [], grade: 7, maxPoints: 10 },
  };
  const ok = (change: object) => shipmentsSchema.safeParse([{ ...shipment, ...change }]).success;

  it('accepts a comment, a grade or both', () => {
    expect(shipmentsSchema.parse([shipment])).toEqual([shipment]);
    expect(ok({ comment: null })).toBe(true);
    expect(ok({ grade: null })).toBe(true);
  });

  it('rejects nothing to send, another submission, no name or the same one twice', () => {
    expect(ok({ comment: null, grade: null })).toBe(false);
    expect(ok({ comment: ' ' })).toBe(false);
    expect(ok({ key: 'ODM3/ODI0/otro' })).toBe(false);
    expect(ok({ name: ' ' })).toBe(false);
    expect(ok({ version: '' })).toBe(false);
    expect(shipmentsSchema.safeParse([]).success).toBe(false);
    expect(shipmentsSchema.safeParse([shipment, shipment]).success).toBe(false);
  });
});

describe('phaseOf', () => {
  const where = { matches: ['same', 'none'] as Match[], returned: false, alert: false };
  const phase = (change: Partial<Sendable> = {}, place: Partial<typeof where> = {}) =>
    phaseOf({ ...base, ...change }, { ...where, ...place });

  it('ready while the comment or the grade are still to be sent', () => {
    expect(phase()).toBe('ready');
    for (const comment of ['none', 'sent', 'passed'] as const) expect(phase({ comment })).toBe('ready');
    for (const grade of ['none', 'returned'] as const) expect(phase({ grade })).toBe('ready');
    // Solo comentario: no hay nada que poner antes en borrador.
    expect(phase({ grade: 'none' }, { matches: ['none'] })).toBe('ready');
  });

  it('done when nothing is left', () => {
    for (const comment of ['none', 'sent', 'passed'] as const)
      for (const grade of ['none', 'returned'] as const) expect(phase({ comment, grade })).toBe('done');
  });

  it('draft while Classroom does not have the same', () => {
    for (const match of ['different', 'missing'] as const) {
      expect(phase({ grade: 'unplaced' }, { matches: ['same', match] })).toBe('draft');
      // Tarea sin nota, con rúbrica: también falta ponerla.
      expect(phase({ grade: 'none' }, { matches: ['none', match] })).toBe('draft');
      expect(phase({ grade: 'returned' }, { matches: ['same', match], returned: true })).toBe('check');
    }
    // Sin poder leer la rúbrica no se sabe si coincide.
    expect(phase({ grade: 'unplaced' })).toBe('draft');
  });

  it('check comes before anything else', () => {
    for (const matches of [['same'], ['missing']] as Match[][]) {
      expect(phase({ comment: 'doubt' }, { matches })).toBe('check');
      expect(phase({ resubmitted: true }, { matches })).toBe('check');
      expect(phase({}, { matches, alert: true })).toBe('check');
    }
    expect(phase({ comment: 'sent', grade: 'returned', resubmitted: true }, { returned: true })).toBe('check');
  });
});

describe('shownComment', () => {
  const validation = { at, levels: [], grade: null, manualGrade: false, comment: 'Bien' };
  const shown = (change: object) => shownComment({ ...emptyCorrection('s1'), validation, ...change });
  const published = (comment: string | null, sure = true) => ({ at, comment, sure });

  it('says where the validated comment is', () => {
    expect(shown({})).toEqual({ text: 'Bien', state: 'ready' });
    expect(shown({ published: published('Bien') })).toEqual({ text: 'Bien', state: 'sent' });
    expect(shown({ published: published('Bien', false) })).toEqual({ text: 'Bien', state: 'doubt' });
    expect(shown({ published: published('Otro') })).toEqual({ text: 'Bien', state: 'ready' });
  });

  it('marked as passed only counts for the last validation', () => {
    expect(shown({ passedAt: at })).toEqual({ text: 'Bien', state: 'passed' });
    expect(shown({ passedAt: new Date(at.getTime() - 1) })).toEqual({ text: 'Bien', state: 'ready' });
    expect(shown({ passedAt: at, published: published('Bien') })).toEqual({ text: 'Bien', state: 'sent' });
  });

  it('without a validated one, shows what the student already has', () => {
    for (const none of [null, { ...validation, comment: '' }]) {
      expect(shown({ validation: none })).toBeNull();
      expect(shown({ validation: none, published: published(null) })).toBeNull();
      expect(shown({ validation: none, published: published('Antes') })).toEqual({ text: 'Antes', state: 'sent' });
      expect(shown({ validation: none, published: published('Antes', false) })).toEqual({
        text: 'Antes',
        state: 'doubt',
      });
    }
  });

  it('never shows what only the AI has proposed', () => {
    const proposal = { at, criteria: [], comment: 'De la IA', warning: '' };
    expect(shown({ validation: null, proposal })).toBeNull();
  });
});
