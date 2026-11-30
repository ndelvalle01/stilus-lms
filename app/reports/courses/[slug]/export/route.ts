import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { courseIdsFor } from "@/lib/access";
import { courseReport } from "@/lib/reports";

// A CSV cell: quoted when it holds a comma, quote or line break. A leading
// = + - or @ is prefixed with ' so a spreadsheet never runs it as a formula.
function cell(value: string | number | null) {
  if (value === null) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text) && typeof value === "string") text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
const round = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

// Downloads a course's roster as a CSV file:  /reports/courses/<slug>/export
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await getCurrentLearner();
  if (!me || !(await can(me, "report", "read"))) return new Response("Not allowed.", { status: 403 });
  const course = await prisma.course.findUnique({ where: { slug }, select: { id: true, slug: true, passMark: true } });
  const ids = await courseIdsFor(me);
  if (!course || (ids !== null && !ids.includes(course.id))) return new Response("Not found.", { status: 404 });

  const { rows, totals } = await courseReport(course);
  const lines = [
    [
      "Student", "Email", "Lessons completed", "Lessons in course", "Chapters read", "Chapters in course",
      "Practice sets done", "Practice sets in course", "Practice best (%)", "Exams taken", "Exams passed",
      "Exams in course", "Exam score, weighted (%)", "Study hours left", "Last active", "Needs attention",
    ],
    ...rows.map((r) => [
      r.name, r.email, r.lessonsDone, totals.lessons, r.chaptersRead, totals.chapters,
      r.practiceDone, totals.practice, round(r.practiceBest), r.examsTaken, r.examsPassed,
      totals.exams, round(r.weighted), r.hoursRemaining, r.lastActive ? r.lastActive.toISOString().slice(0, 10) : null,
      r.flags.join("; "),
    ]),
  ];
  const today = new Date().toISOString().slice(0, 10);
  return new Response(lines.map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="staxlib-roster-${course.slug}-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
