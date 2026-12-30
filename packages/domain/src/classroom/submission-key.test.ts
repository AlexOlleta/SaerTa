import { describe, expect, it } from 'vitest';
import { submissionKey } from './submission-key';

const BASE = 'https://classroom.google.com';
const PATH = '/c/ODM3/a/ODI0/submissions/by-status/and-sort-last-name/student/Mjky';

describe('submissionKey', () => {
  it('is the same however the submission is reached', () => {
    for (const path of [
      PATH,
      `/u/1${PATH}`,
      `${PATH}/`,
      `${PATH}?hl=es#x`,
      '/c/ODM3/a/ODI0/submissions/student/Mjky',
    ]) {
      expect(submissionKey(BASE + path)).toBe('ODM3/ODI0/Mjky');
    }
    expect(submissionKey(`${BASE}/c/a=/sa/b=/submissions/student/c=`)).toBe('a=/b=/c=');
  });

  it('is null anywhere else', () => {
    for (const address of [
      '',
      PATH,
      `https://classroom.google.com.x.test${PATH}`,
      `http://classroom.google.com${PATH}`,
      `${BASE}/x${PATH}`,
      `${BASE}${PATH}/otra`,
      `${BASE}/c/ODM3/a/ODI0/submissions/by-status/and-sort-last-name/list`,
      `${BASE}/c/ODM3/a/ODI0/details`,
    ]) {
      expect(submissionKey(address)).toBeNull();
    }
  });
});
