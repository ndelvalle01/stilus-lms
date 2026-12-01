import { prisma } from "./db";
import { courseReport, type CourseReport, type RosterRow } from "./reports";

// The gradebook of a classroom. A student's score on an exam is their
// recency-weighted score across attempts, as everywhere else. Their grade is the
// average of those scores, each counted by the weight the teacher gave the exam.
//
// An exam the student has not taken is left out of the grade while the
// classroom is open, so early grades are not dragged down, and counts as zero
// in the final grade saved when the classroom is closed.
//
// Assignments count in the same grade, each by its own weight, for the students
// they were assigned to. One the teacher has graded counts at its score. One
// not yet graded is left out; in the final grade, one never handed in counts as zero.

export const MAX_WEIGHT = 100;

export type GradeExam = { id: number; title: string; chapter: number; weight: number };
export type GradeAssignment = { id: number; title: string; chapter: number; lesson: string; dueAt: Date; weight: number };
// One student's copy of an assignment. A student it was not assigned to has none.
export type GradeWork = { score: number | null; handedIn: boolean };

export type GradeRow = {
  learnerId: number;
  name: string;
  email: string;
  scores: Map<number, number | null>; // by exam id; null when not taken
  work: Map<number, GradeWork>; // by assignment id; only the assignments given to this student
  grade: number | null; // exams taken and assignments graded so far
  finalGrade: number | null; // every counted exam and assignment, untaken and never handed in as zero
  assignmentsGiven: number; // counted assignments assigned to this student
  assignmentsGraded: number;
  examsTaken: number;
  examsPassed: number;
  report: RosterRow | null; // progress and activity, for pacing
};

export type Gradebook = { exams: GradeExam[]; assignments: GradeAssignment[]; rows: GradeRow[]; report: CourseReport };

// The weighted average of a student's exam scores and assignment grades. With
// zeroFill, an exam not taken and an assignment never handed in count as zero;
// work handed in but not yet graded is left out either way.
export function weightedGrade(
  exams: GradeExam[],
  scores: Map<number, number | null>,
  zeroFill: boolean,
  assignments: GradeAssignment[] = [],
  work: Map<number, GradeWork> = new Map()
) {
  let sum = 0;
  let weights = 0;
  for (const e of exams) {
    const score = scores.get(e.id) ?? null;
    if (e.weight <= 0 || (score === null && !zeroFill)) continue;
    sum += e.weight * (score ?? 0);
    weights += e.weight;
  }
  for (const a of assignments) {
    const w = work.get(a.id);
    if (!w || a.weight <= 0) continue;
    if (w.score === null && !(zeroFill && !w.handedIn)) continue;
    sum += a.weight * (w.score ?? 0);
    weights += a.weight;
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
  const [report, weights, set] = await Promise.all([
    courseReport(classroom.course, students.map((s) => s.id), classroom.closedAt ?? undefined),
    prisma.classroomExamWeight.findMany({
      where: { classroomId: classroom.id },
      select: { assessmentId: true, weight: true },
    }),
    prisma.assignment.findMany({
      where: { classroomId: classroom.id },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        dueAt: true,
        weight: true,
        lesson: { select: { title: true, module: { select: { position: true } } } },
        work: {
          where: { learnerId: { in: students.map((s) => s.id) } },
          select: { learnerId: true, score: true, submittedAt: true },
        },
      },
    }),
  ]);
  const assignments: GradeAssignment[] = set.map((a) => ({
    id: a.id,
    title: a.title,
    chapter: a.lesson.module.position,
    lesson: a.lesson.title,
    dueAt: a.dueAt,
    weight: a.weight,
  }));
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
      const work = new Map<number, GradeWork>();
      for (const a of set) {
        const mine = a.work.find((w) => w.learnerId === s.id);
        if (mine) work.set(a.id, { score: mine.score, handedIn: mine.submittedAt !== null });
      }
      const given = assignments.filter((a) => a.weight > 0 && work.has(a.id));
      return {
        learnerId: s.id,
        name: s.name,
        email: s.email,
        scores,
        work,
        grade: weightedGrade(exams, scores, false, assignments, work),
        finalGrade: weightedGrade(exams, scores, true, assignments, work),
        assignmentsGiven: given.length,
        assignmentsGraded: given.filter((a) => work.get(a.id)?.score != null).length,
        examsTaken: counted.filter((r) => r.weighted !== null).length,
        examsPassed: counted.filter((r) => r.passed).length,
        report: report.rows.find((r) => r.learnerId === s.id) ?? null,
      };
    });
  return { exams, assignments, rows, report };
}

// For each assignment: how many students it was given to, how many are graded, and their average.
export function assignmentAverages(book: Gradebook) {
  return book.assignments.map((a) => {
    const copies = book.rows.map((r) => r.work.get(a.id)).filter((w): w is GradeWork => w !== undefined);
    const scores = copies.map((w) => w.score).filter((s): s is number => s !== null);
    return {
      ...a,
      given: copies.length,
      handedIn: copies.filter((w) => w.handedIn).length,
      graded: scores.length,
      average: scores.length > 0 ? scores.reduce((x, y) => x + y, 0) / scores.length : null,
    };
  });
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
