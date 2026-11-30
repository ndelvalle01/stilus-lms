import { prisma } from "./db";
import { courseReport, type CourseReport, type RosterRow } from "./reports";

// The gradebook of a classroom. A student's score on an exam is their
// recency-weighted score across attempts, as everywhere else. Their grade is the
// average of those scores, each counted by the weight the teacher gave the exam.
//
// An exam the student has not taken is left out of the grade while the
// classroom is open, so early grades are not dragged down, and counts as zero
// in the final grade saved when the classroom is closed.

export const MAX_WEIGHT = 100;

export type GradeExam = { id: number; title: string; chapter: number; weight: number };

export type GradeRow = {
  learnerId: number;
  name: string;
  email: string;
  scores: Map<number, number | null>; // by exam id; null when not taken
  grade: number | null; // exams taken so far only
  finalGrade: number | null; // every counted exam, untaken ones as zero
  examsTaken: number;
  examsPassed: number;
  report: RosterRow | null; // progress and activity, for pacing
};

export type Gradebook = { exams: GradeExam[]; rows: GradeRow[]; report: CourseReport };

// The weighted average of the scores given. With zeroFill an exam with no score counts as zero.
export function weightedGrade(exams: GradeExam[], scores: Map<number, number | null>, zeroFill: boolean) {
  let sum = 0;
  let weights = 0;
  for (const e of exams) {
    const score = scores.get(e.id) ?? null;
    if (e.weight <= 0 || (score === null && !zeroFill)) continue;
    sum += e.weight * (score ?? 0);
    weights += e.weight;
  }
  return weights > 0 ? sum / weights : null;
}

type ClassroomRef = { id: number; course: { id: number; passMark: number }; closedAt?: Date | null };

// The gradebook for these students of a classroom, in name order. A closed
// classroom counts only attempts handed in by the time it was closed.
export async function gradebook(
  classroom: ClassroomRef,
  students: { id: number; name: string; email: string }[]
): Promise<Gradebook> {
  const [report, weights] = await Promise.all([
    courseReport(classroom.course, students.map((s) => s.id), classroom.closedAt ?? undefined),
    prisma.classroomExamWeight.findMany({
      where: { classroomId: classroom.id },
      select: { assessmentId: true, weight: true },
    }),
  ]);
  const weightOf = new Map(weights.map((w) => [w.assessmentId, w.weight]));

  // Every published exam of the course, in chapter order. All students share the same list.
  const exams: GradeExam[] = [];
  const seen = new Set<number>();
  for (const results of report.exams.values())
    for (const r of results)
      if (!seen.has(r.examId)) {
        seen.add(r.examId);
        exams.push({ id: r.examId, title: r.title, chapter: r.chapter, weight: weightOf.get(r.examId) ?? 1 });
      }

  const rows = [...students]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s): GradeRow => {
      const results = report.exams.get(s.id) ?? [];
      const scores = new Map<number, number | null>(results.map((r) => [r.examId, r.weighted]));
      const counted = results.filter((r) => (weightOf.get(r.examId) ?? 1) > 0);
      return {
        learnerId: s.id,
        name: s.name,
        email: s.email,
        scores,
        grade: weightedGrade(exams, scores, false),
        finalGrade: weightedGrade(exams, scores, true),
        examsTaken: counted.filter((r) => r.weighted !== null).length,
        examsPassed: counted.filter((r) => r.passed).length,
        report: report.rows.find((r) => r.learnerId === s.id) ?? null,
      };
    });
  return { exams, rows, report };
}

// The class's average score on each exam, over the students who have taken it.
export function examAverages(book: Gradebook) {
  return book.exams.map((e) => {
    const scores = book.rows.map((r) => r.scores.get(e.id) ?? null).filter((s): s is number => s !== null);
    return {
      ...e,
      taken: scores.length,
      average: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    };
  });
}
