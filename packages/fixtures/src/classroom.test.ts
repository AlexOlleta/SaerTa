import { describe, expect, it } from 'vitest';
import { analizarTexto } from '../../../scripts/lib/detectores.mjs';
import { generateCourses } from './classroom';
import { generateTeachers } from './teachers';

const teachers = generateTeachers({ seed: 2026, domain: 'centro.test' });
const courses = generateCourses({ seed: 2026, teachers });

describe('generateCourses', () => {
  it('is reproducible and gives every teacher their own courses', () => {
    expect(generateCourses({ seed: 2026, teachers })).toEqual(courses);
    expect(new Set(courses.map((c) => c.course.id)).size).toBe(courses.length);
    for (const { id } of teachers) expect(courses.filter((c) => c.teacherId === id)).toHaveLength(3);
  });

  it('gives one submission per student and task, with every status somewhere', () => {
    const statuses = new Set<string>();
    for (const { students, work } of courses) {
      for (const { submissions } of work) {
        expect(submissions.map((s) => s.studentId)).toEqual(students.map((s) => s.id));
        for (const s of submissions) statuses.add(s.status);
      }
    }
    expect([...statuses].sort()).toEqual(['missing', 'returned', 'turnedIn']);
  });

  it('only returns grades of returned work, within the maximum', () => {
    for (const { work, submissions } of courses.flatMap((c) => c.work)) {
      for (const s of submissions) {
        if (s.status !== 'returned') expect(s.assignedGrade).toBeNull();
        expect(s.draftGrade ?? 0).toBeLessThanOrEqual(work.maxPoints ?? 0);
      }
    }
  });

  it('passes the personal data scanner', () => {
    expect(analizarTexto(JSON.stringify({ teachers, courses }, null, 1))).toEqual([]);
  });
});
