import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { courseReport } from "@/lib/reports";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { covers, day, percent, reportViewer } from "@/app/reports/access";

type Props = { params: Promise<{ id: string }> };

async function Student({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const { courseIds } = await reportViewer();
  const student = await prisma.learner.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      enrollments: {
        select: { course: { select: { id: true, slug: true, title: true, passMark: true } } },
      },
    },
  });
  // Only students, and only in courses the viewer reports on.
  const courses = (student?.enrollments ?? [])
    .map((e) => e.course)
    .filter((c) => covers(courseIds, c.id))
    .sort((a, b) => a.title.localeCompare(b.title));
  if (!student || student.role !== "LEARNER" || courses.length === 0) notFound();

  const reports = await Promise.all(
    courses.map(async (course) => {
      const report = await courseReport(course, [student.id]);
      return { course, totals: report.totals, row: report.rows[0], exams: report.exams.get(student.id) ?? [] };
    })
  );

  return (
    <>
      <Banner
        crumbs={[{ label: "Reports", href: "/reports" }]}
        title={student.name}
        subtitle={`${student.email} · ${courses.length} ${courses.length === 1 ? "course" : "courses"} you report on`}
        tabs={[{ label: "← All reports", href: "/reports" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {reports.map(({ course, totals, row, exams }) => {
          if (!row) return null;
          const taken = exams.filter((e) => e.attempts.length > 0);
          return (
            <section key={course.id} aria-labelledby={`c-${course.id}`} className="ui-card p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id={`c-${course.id}`} className="text-xl font-bold">{course.title}</h2>
                <a className="ui-link text-sm" href={`/reports/courses/${course.slug}`}>Course roster →</a>
              </div>
              {row.flags.length > 0 && (
                <p className="mt-2">
                  {row.flags.map((f) => (
                    <span key={f} className="ui-flag">{f}</span>
                  ))}
                </p>
              )}
              <dl className="ui-facts mt-4">
                <div><dt>Lessons</dt><dd>{row.lessonsDone} / {totals.lessons}</dd></div>
                <div><dt>Chapters read</dt><dd>{row.chaptersRead} / {totals.chapters}</dd></div>
                <div><dt>Practice sets</dt><dd>{row.practiceDone} / {totals.practice}</dd></div>
                <div><dt>Practice best</dt><dd>{percent(row.practiceBest)}</dd></div>
                <div><dt>Exams passed</dt><dd>{row.examsPassed} / {totals.exams}</dd></div>
                <div><dt>Exam score</dt><dd>{percent(row.weighted)}</dd></div>
                <div><dt>Study hours left</dt><dd>{row.hoursRemaining.toFixed(1)} of {totals.hours.toFixed(1)}</dd></div>
                <div><dt>Last active</dt><dd>{day(row.lastActive)}</dd></div>
              </dl>

              <h3 className="mt-6 font-semibold">Exam attempts (pass mark {course.passMark}%)</h3>
              {taken.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No exams taken yet.</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="ui-table ui-matrix w-full text-sm">
                    <thead>
                      <tr>
                        <th scope="col">Exam</th>
                        <th scope="col" className="text-right">Chapter</th>
                        <th scope="col">Attempts, oldest first</th>
                        <th scope="col" className="text-right">Best</th>
                        <th scope="col" className="text-right">Weighted</th>
                        <th scope="col">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {taken.map((e) => (
                        <tr key={e.examId}>
                          <th scope="row">{e.title}</th>
                          <td className="text-right tabular-nums">{e.chapter}</td>
                          <td>
                            {e.attempts.map((a, i) => (
                              <span key={i} className="mr-3 inline-block whitespace-nowrap tabular-nums">
                                {Math.round(a.score)}% <span className="text-xs text-muted">{day(a.date)}</span>
                              </span>
                            ))}
                          </td>
                          <td className="text-right tabular-nums">{percent(e.best)}</td>
                          <td className="text-right tabular-nums">{percent(e.weighted)}</td>
                          <td>
                            <span className={`ui-status ${e.passed ? "ui-status-published" : "ui-status-in_review"}`}>
                              {e.passed ? "Passed" : "Not passed"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}

export default function StudentReportPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Student {...props} />
    </Suspense>
  );
}
