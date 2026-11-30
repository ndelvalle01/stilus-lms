import { classAverage } from "@/lib/classrooms";
import { gradebook, type GradeRow } from "@/lib/gradebook";
import { chapterSchedule, expectedFraction, paceOf, riskFlags, targetChapter, type Pace } from "@/lib/pacing";

type ClassroomWithRoster = {
  id: number;
  status: "OPEN" | "CLOSED";
  startDate: Date;
  endDate: Date;
  closedAt: Date | null;
  classAverage: number | null;
  course: { id: number; passMark: number };
  students: { learnerId: number; finalAverage: number | null; learner: { id: number; name: string; email: string } }[];
};

export type ShownRow = GradeRow & {
  shown: number | null; // the grade to display
  pace: Pace;
  flags: string[]; // why the student may need attention; empty once the classroom is closed
};

// A classroom's gradebook with, for each student, the grade to show (the grade so
// far while it is open, the grade saved at closing once it is closed), how far
// along they are against the schedule, and what may need the teacher's attention.
export async function classroomBook(classroom: ClassroomWithRoster) {
  const book = await gradebook(classroom, classroom.students.map((s) => s.learner));
  const closed = classroom.status === "CLOSED";
  const today = closed ? (classroom.closedAt ?? new Date()) : new Date();
  const hours = book.report.totals.hours;
  const saved = new Map(classroom.students.map((s) => [s.learnerId, s.finalAverage]));
  const rows: ShownRow[] = book.rows.map((r) => {
    const pace = paceOf(r.report, hours, classroom.startDate, classroom.endDate, today);
    return {
      ...r,
      shown: closed ? (saved.get(r.learnerId) ?? null) : r.grade,
      pace,
      flags: closed ? [] : riskFlags(r.report, pace, r.grade, classroom.course.passMark),
    };
  });
  const schedule = chapterSchedule(book.report.chapters, classroom.startDate, classroom.endDate);
  return {
    book,
    rows,
    closed,
    average: closed ? classroom.classAverage : classAverage(rows.map((r) => r.shown)),
    schedule,
    target: targetChapter(schedule, today),
    expected: expectedFraction(classroom.startDate, classroom.endDate, today),
    started: today.getTime() >= classroom.startDate.getTime(),
  };
}
