import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { dayText, scoreText } from "@/lib/classrooms";
import { assignmentAverages, examAverages } from "@/lib/gradebook";
import { momentText } from "@/lib/assignments";
import Banner from "@/app/Banner";
import { BarList } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomBook } from "@/app/classrooms/book";

type Props = { params: Promise<{ id: string }> };

// A class average is shown to a student only when at least this many classmates
// have a score, so it never gives away one person's result.
const MIN_FOR_AVERAGE = 3;

// A student's own grades in one of their classrooms. They see their scores and
// the class average, never another student's results.
async function MyGrades({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const classroom = await prisma.classroom.findFirst({
    where: { id, students: { some: { learnerId: me.id } } },
    include: {
      course: { select: { id: true, slug: true, title: true, passMark: true } },
      teacher: { select: { name: true } },
      students: { include: { learner: { select: { id: true, name: true, email: true } } } },
    },
  });
  if (!classroom) notFound();

  const { book, rows, closed, target, expected, started } = await classroomBook(classroom);
  const mine = rows.find((r) => r.learnerId === me.id);
  if (!mine) notFound();
  const passMark = classroom.course.passMark;
  const exams = examAverages(book);
  const counted = exams.filter((e) => e.weight > 0);
  // Only the assignments set for this student; a share is of everything that counts for them.
  const assignments = assignmentAverages(book).filter((a) => mine.work.has(a.id));
  const totalWeight = counted.reduce((n, e) => n + e.weight, 0) + assignments.reduce((n, a) => n + a.weight, 0);
  const progress = mine.pace.progress * 100;
  const course = `/courses/${classroom.course.slug}`;

  return (
    <>
      <Banner
        crumbs={[{ label: classroom.course.title, href: course }]}
        title="My grades"
        subtitle={`${withId(classroom)} · taught by ${classroom.teacher.name} · ${dayText(classroom.startDate)} to ${dayText(classroom.endDate)} · ${closed ? "closed" : "open"}`}
        tabs={[{ label: "⌂ Course home", href: course }, { label: "Announcements", href: `/announcements/${classroom.id}` }, { label: "Discussion", href: `/forum/${classroom.id}` }, { label: "Syllabus", href: `/syllabus/${classroom.id}` }, { label: "My assignments", href: "/assignments" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>{closed ? "Final grade" : "Grade so far"}</dt><dd>{scoreText(mine.shown)}</dd></div>
            <div><dt>Pass mark</dt><dd>{passMark}%</dd></div>
            <div><dt>Exams taken</dt><dd>{mine.examsTaken} of {counted.length}</dd></div>
            {mine.assignmentsGiven > 0 && (
              <div><dt>Assignments graded</dt><dd>{mine.assignmentsGraded} of {mine.assignmentsGiven}</dd></div>
            )}
            <div><dt>Course progress</dt><dd>{Math.round(progress)}%</dd></div>
            {!closed && started && <div><dt>Expected today</dt><dd>{Math.round(expected * 100)}%</dd></div>}
          </dl>
          <p className="mt-4 text-sm text-muted">
            {closed
              ? "This classroom is closed and your grade is final. An exam you did not take, or an assignment you never handed in, counts as zero."
              : `Your grade so far counts only the exams you have taken and the assignments your teacher has graded. When the classroom closes, an exam not taken or an assignment never handed in counts as zero; today that would make your grade ${scoreText(mine.finalGrade)}.`}
          </p>
        </section>

        <section aria-labelledby="exams-heading" className="ui-card p-6">
          <h2 id="exams-heading" className="text-xl font-bold">Your score on each exam</h2>
          <p className="mt-1 text-sm text-muted">
            Your score is weighted toward your most recent attempts. The class average appears once at least{" "}
            {MIN_FOR_AVERAGE} classmates have taken the exam.
          </p>
          <div className="mt-4">
            {exams.length === 0 ? (
              <p className="text-sm text-muted">This course has no exams yet.</p>
            ) : (
              <BarList
                label="Your score and the class average on each exam"
                series={["You", "Class average"]}
                mark={{ value: passMark, label: `Pass mark ${passMark}%` }}
                rows={exams.map((e) => ({
                  key: e.id,
                  label: e.title,
                  sub:
                    `Chapter ${e.chapter} · ` +
                    (e.weight > 0 && totalWeight > 0 ? `counts ${Math.round((e.weight / totalWeight) * 100)}% of the grade` : "not counted in the grade"),
                  value: mine.scores.get(e.id) ?? null,
                  compare: e.taken >= MIN_FOR_AVERAGE ? e.average : null,
                  note: "not taken",
                  href: `/exams/${e.id}`,
                }))}
              />
            )}
          </div>
        </section>

        {assignments.length > 0 && (
          <section aria-labelledby="work-heading" className="ui-card p-6">
            <h2 id="work-heading" className="text-xl font-bold">Your grade on each assignment</h2>
            <p className="mt-1 text-sm text-muted">
              The grade your teacher gave your written work. The class average appears once at least{" "}
              {MIN_FOR_AVERAGE} classmates have been graded.
            </p>
            <div className="mt-4">
              <BarList
                label="Your grade and the class average on each assignment"
                series={["You", "Class average"]}
                mark={{ value: passMark, label: `Pass mark ${passMark}%` }}
                rows={assignments.map((a) => {
                  const w = mine.work.get(a.id);
                  return {
                    key: `a${a.id}`,
                    label: a.title,
                    sub:
                      `Chapter ${a.chapter} · due ${momentText(a.dueAt)} · ` +
                      (a.weight > 0 && totalWeight > 0 ? `counts ${Math.round((a.weight / totalWeight) * 100)}% of the grade` : "not counted in the grade"),
                    value: w?.score ?? null,
                    compare: a.graded >= MIN_FOR_AVERAGE ? a.average : null,
                    note: w?.handedIn ? "handed in, not graded yet" : "not handed in",
                    href: `/assignments/${a.id}`,
                  };
                })}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="pace-heading" className="ui-card p-6">
          <h2 id="pace-heading" className="text-xl font-bold">Your pace</h2>
          <p className="mt-1 text-sm text-muted">
            {closed
              ? "How much of the course you had finished when the classroom closed."
              : !started
                ? `The classroom starts on ${dayText(classroom.startDate)}.`
                : mine.pace.behind
                  ? `You are behind schedule. To finish by ${dayText(classroom.endDate)}, the class should be on Chapter ${target?.position ?? "—"} today.`
                  : `You are on schedule. The class target today is Chapter ${target?.position ?? "—"}.`}
          </p>
          <div className="mt-4">
            <BarList
              label="Your progress through the course"
              mark={started ? { value: expected * 100, label: `Expected ${closed ? "at closing" : "today"} ${Math.round(expected * 100)}%` } : undefined}
              rows={[{ key: "me", label: "Course progress", sub: `${(mine.report?.hoursRemaining ?? 0).toFixed(1)} study hours left`, value: progress }]}
            />
          </div>
        </section>
      </main>
    </>
  );
}

export default function MyGradesPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <MyGrades {...props} />
    </Suspense>
  );
}
