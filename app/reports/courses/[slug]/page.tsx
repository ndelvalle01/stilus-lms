import { Suspense } from "react";
import { examScope } from "@/lib/org";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { can } from "@/lib/entitlements";
import { INACTIVE_DAYS, courseReport } from "@/lib/reports";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { covers, day, percent, reportViewer } from "@/app/reports/access";
import { setPassMark } from "@/app/reports/actions";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

async function Roster({ params, searchParams }: Props) {
  const { slug } = await params;
  const { me, courseIds } = await reportViewer();
  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      passMark: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          assessments: {
            where: { ...(await examScope()), kind: "EXAM", status: { in: ["PUBLISHED", "RETIRED"] } },
            orderBy: { id: "asc" },
            select: { id: true, title: true, status: true },
          },
        },
      },
    },
  });
  if (!course || !covers(courseIds, course.id)) notFound();

  const { ok, error } = await searchParams;
  // The pass mark is shared by every organization, so only the one that runs the site may change it.
  const [report, mayEdit] = await Promise.all([courseReport(course), can(me, "report", "update").then((may) => may && me.organization.isHome)]);
  const { totals, rows } = report;
  const flagged = rows.filter((r) => r.flags.length > 0).length;
  // Attempts counted here are the students' submitted attempts, the same ones the analysis uses.
  const tries = new Map<number, number>();
  for (const results of report.exams.values())
    for (const r of results) tries.set(r.examId, (tries.get(r.examId) ?? 0) + r.attempts.length);
  const exams = course.modules.flatMap((m) => m.assessments.map((e) => ({ ...e, chapter: m.position })));

  return (
    <>
      <Banner
        crumbs={[{ label: "Reports", href: "/reports" }]}
        title={course.title}
        subtitle={`${rows.length} ${rows.length === 1 ? "student" : "students"} · ${flagged} may need attention · pass mark ${course.passMark}%`}
        tabs={[
          { label: "← All reports", href: "/reports" },
          { label: "⌂ Course home", href: `/courses/${course.slug}` },
        ]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-[90rem] space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-labelledby="roster-heading" className="ui-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="roster-heading" className="text-xl font-bold">Course roster</h2>
            {rows.length > 0 && (
              <a className="ui-btn-ghost text-sm" href={`/reports/courses/${course.slug}/export`}>
                Download as CSV
              </a>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            The course has {totals.chapters} chapters, {totals.lessons} lessons, {totals.practice} practice sets,{" "}
            {totals.exams} {totals.exams === 1 ? "exam" : "exams"} and about {totals.hours.toFixed(1)} study hours.
          </p>
          {rows.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No students are assigned to this course.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col" className="text-right">Lessons</th>
                    <th scope="col" className="text-right">Chapters read</th>
                    <th scope="col" className="text-right">Practice sets</th>
                    <th scope="col" className="text-right">Practice best</th>
                    <th scope="col" className="text-right">Exams passed</th>
                    <th scope="col" className="text-right">Exam score</th>
                    <th scope="col" className="text-right">Hours left</th>
                    <th scope="col">Last active</th>
                    <th scope="col">Needs attention</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.learnerId}>
                      <th scope="row">
                        <a className="ui-link" href={`/reports/students/${r.learnerId}`}>{r.name}</a>
                        <span className="block text-xs font-normal text-muted">{r.email}</span>
                      </th>
                      <td className="text-right tabular-nums">{r.lessonsDone} / {totals.lessons}</td>
                      <td className="text-right tabular-nums">{r.chaptersRead} / {totals.chapters}</td>
                      <td className="text-right tabular-nums">{r.practiceDone} / {totals.practice}</td>
                      <td className="text-right tabular-nums">{percent(r.practiceBest)}</td>
                      <td className="text-right tabular-nums">
                        {r.examsPassed} / {totals.exams}
                        {r.examsTaken > r.examsPassed && (
                          <span className="block text-xs text-muted">{r.examsTaken} taken</span>
                        )}
                      </td>
                      <td className="text-right tabular-nums">{percent(r.weighted)}</td>
                      <td className="text-right tabular-nums">{r.hoursRemaining.toFixed(1)}</td>
                      <td>{day(r.lastActive)}</td>
                      <td>
                        {r.flags.length === 0 ? (
                          <span className="text-muted">—</span>
                        ) : (
                          r.flags.map((f) => (
                            <span key={f} className="ui-flag">{f}</span>
                          ))
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            Exams passed counts exams whose best score reached the pass mark. Exam score is the average of the
            recency-weighted score on each exam taken. Hours left is the study time remaining on the course
            roadmap. A student is flagged when inactive for {INACTIVE_DAYS} days or more, when not yet started,
            or when a finished chapter has an exam not yet passed.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <section aria-labelledby="exams-heading" className="ui-card p-6">
            <h2 id="exams-heading" className="text-xl font-bold">Exam analysis</h2>
            {exams.length === 0 ? (
              <p className="mt-3 text-sm text-muted">This course has no exams yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="ui-table ui-matrix w-full text-sm">
                  <thead>
                    <tr>
                      <th scope="col">Exam</th>
                      <th scope="col" className="text-right">Chapter</th>
                      <th scope="col" className="text-right">Student attempts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exams.map((e) => (
                      <tr key={e.id}>
                        <th scope="row">
                          <a className="ui-link" href={`/reports/exams/${e.id}`}>{e.title}</a>
                          {e.status === "RETIRED" && <span className="ml-2 text-xs font-normal text-muted">retired</span>}
                        </th>
                        <td className="text-right tabular-nums">{e.chapter}</td>
                        <td className="text-right tabular-nums">{tries.get(e.id) ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="mark-heading" className="ui-card self-start p-6">
            <h2 id="mark-heading" className="text-xl font-bold">Pass mark</h2>
            <p className="mt-1 text-sm text-muted">
              An exam counts as passed, here and on students&rsquo; roadmaps, when the best score reaches this mark.
            </p>
            {mayEdit ? (
              <form action={setPassMark} className="mt-4 flex items-end gap-3">
                <input type="hidden" name="courseId" value={course.id} />
                <label className="block text-sm">
                  <span className="ui-label">Percent</span>
                  <input
                    name="passMark"
                    type="number"
                    min={1}
                    max={100}
                    defaultValue={course.passMark}
                    required
                    className="ui-input mt-1 w-28"
                  />
                </label>
                <button className="ui-btn">Save</button>
              </form>
            ) : (
              <p className="mt-3 text-2xl font-bold">{course.passMark}%</p>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

export default function CourseReportPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Roster {...props} />
    </Suspense>
  );
}
