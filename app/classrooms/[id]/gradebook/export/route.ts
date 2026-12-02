import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { dayText, visibleClassrooms } from "@/lib/classrooms";
import { assignmentAverages, examAverages } from "@/lib/gradebook";
import { csvText } from "@/lib/csv";
import { classroomBook } from "@/app/classrooms/book";

const round = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

// Downloads a classroom's gradebook as a CSV file:  /classrooms/<id>/gradebook/export
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const me = await getCurrentLearner();
  if (!me || !(await can(me, "classroom", "read"))) return new Response("Not allowed.", { status: 403 });
  const classroom = Number.isInteger(id)
    ? await prisma.classroom.findFirst({
        where: { id, ...visibleClassrooms(me) },
        include: {
          course: { select: { id: true, title: true, passMark: true } },
          teacher: { select: { name: true } },
          students: { include: { learner: { select: { id: true, name: true, email: true } } } },
        },
      })
    : null;
  if (!classroom) return new Response("Not found.", { status: 404 });

  const { book, rows, average, closed } = await classroomBook(classroom);
  const exams = examAverages(book);
  const assignments = assignmentAverages(book);
  // A blank assignment cell means not assigned or not yet graded.
  const passMark = classroom.course.passMark;
  const lines = [
    [
      "Student", "Email",
      ...exams.map((e) => `Ch ${e.chapter}: ${e.title} (%)`),
      ...assignments.map((a) => `Assignment, Ch ${a.chapter}: ${a.title} (%)`),
      "Exams taken", "Exams passed", "Assignments graded", "Assignments given",
      closed ? "Final grade (%)" : "Grade so far (%)",
      ...(closed ? [] : ["Grade if closed today (%)"]),
      "Result", "Classroom ID", "Classroom", "Course", "Teacher", "Start date", "End date", "Status",
    ],
    ["Weight", null, ...exams.map((e) => e.weight), ...assignments.map((a) => a.weight), null, null, null, null, null, ...(closed ? [] : [null]), `Pass mark ${passMark}%`],
    ...rows.map((r) => [
      r.name, r.email,
      ...exams.map((e) => round(r.scores.get(e.id) ?? null)),
      ...assignments.map((a) => round(r.work.get(a.id)?.score ?? null)),
      r.examsTaken, r.examsPassed, r.assignmentsGraded, r.assignmentsGiven,
      round(r.shown),
      ...(closed ? [] : [round(r.finalGrade)]),
      r.shown === null ? null : r.shown >= passMark ? "Pass" : "Below pass mark",
      classroom.code, classroom.name, classroom.course.title, classroom.teacher.name,
      dayText(classroom.startDate), dayText(classroom.endDate), closed ? "Closed" : "Open",
    ]),
    ["Class average", null, ...exams.map((e) => round(e.average)), ...assignments.map((a) => round(a.average)), null, null, null, null, round(average)],
  ];
  return new Response(csvText(lines), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stilus-grades-classroom-${classroom.id}-${dayText(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
