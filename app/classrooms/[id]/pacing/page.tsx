import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { dayText } from "@/lib/classrooms";
import { INACTIVE_DAYS } from "@/lib/reports";
import { PACE_TOLERANCE } from "@/lib/pacing";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import { classroomBook } from "@/app/classrooms/book";

type Props = { params: Promise<{ id: string }> };

const share = (n: number) => `${Math.round(n * 100)}%`;

async function Pacing({ params }: Props) {
  const { classroom, tabs, isOpen } = await classroomView((await params).id);
  const { book, rows, schedule, target, expected, started } = await classroomBook(classroom);
  const today = dayText(new Date());
  const behind = rows.filter((r) => r.pace.behind).length;
  const flagged = rows.filter((r) => r.flags.length > 0).length;
  // Students who need attention first, then by how far along they are.
  const ordered = [...rows].sort((a, b) => b.flags.length - a.flags.length || a.pace.progress - b.pace.progress);

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Pacing"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${dayText(classroom.startDate)} to ${dayText(classroom.endDate)}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Class time elapsed</dt><dd>{share(expected)}</dd></div>
            <div>
              <dt>{isOpen ? "Today's target" : "Target at closing"}</dt>
              <dd>{target ? `Chapter ${target.position}` : "—"}</dd>
            </div>
            <div><dt>Behind schedule</dt><dd>{behind} of {rows.length}</dd></div>
            {isOpen && <div><dt>Need attention</dt><dd>{flagged}</dd></div>}
            <div><dt>Study hours in course</dt><dd>{book.report.totals.hours.toFixed(1)}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            The course&rsquo;s study hours, the same estimates as the roadmap, are spread evenly over the
            classroom&rsquo;s dates. A student is behind schedule when their progress trails the class time elapsed
            by more than {Math.round(PACE_TOLERANCE * 100)} points.
            {!started && " The classroom has not started, so nobody is flagged yet."}
            {!isOpen && " The classroom is closed; figures are as they stood at closing."}
          </p>
        </section>

        <section aria-labelledby="students-heading" className="ui-card p-6">
          <h2 id="students-heading" className="text-xl font-bold">Students against the schedule</h2>
          {rows.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No students are registered yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col" className="text-right">Progress</th>
                    <th scope="col" className="text-right">Expected</th>
                    <th scope="col" className="text-right">Chapters read</th>
                    <th scope="col" className="text-right">Hours left</th>
                    <th scope="col">Last active</th>
                    <th scope="col">Needs attention</th>
                  </tr>
                </thead>
                <tbody>
                  {ordered.map((r) => (
                    <tr key={r.learnerId}>
                      <th scope="row">
                        {r.name}
                        <span className="block text-xs font-normal text-muted">{r.email}</span>
                      </th>
                      <td className="text-right tabular-nums">{share(r.pace.progress)}</td>
                      <td className="text-right tabular-nums text-muted">{share(r.pace.expected)}</td>
                      <td className="text-right tabular-nums">{r.report?.chaptersRead ?? 0} / {book.report.totals.chapters}</td>
                      <td className="text-right tabular-nums">{(r.report?.hoursRemaining ?? book.report.totals.hours).toFixed(1)}</td>
                      <td>{r.report?.lastActive ? dayText(r.report.lastActive) : "—"}</td>
                      <td>
                        {r.flags.length === 0 ? (
                          <span className="text-muted">{isOpen && started ? "On schedule" : "—"}</span>
                        ) : (
                          r.flags.map((f) => <span key={f} className="ui-flag">{f}</span>)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            Flags: Behind schedule; Below pass mark (grade so far under {classroom.course.passMark}%); Not started;
            Inactive (no activity for {INACTIVE_DAYS} days or more); exams waiting (a chapter is read but its exam is
            not yet passed).
          </p>
        </section>

        <section aria-labelledby="schedule-heading" className="ui-card p-6">
          <h2 id="schedule-heading" className="text-xl font-bold">Chapter schedule</h2>
          <p className="mt-1 text-sm text-muted">
            When each chapter, with its exam, should be finished to end the course on the classroom&rsquo;s end date.
            Change the classroom&rsquo;s dates on the Roster page and the schedule follows.
          </p>
          {schedule.length === 0 ? (
            <p className="mt-3 text-sm text-muted">This course has no chapters yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Chapter</th>
                    <th scope="col" className="text-right">Study hours</th>
                    <th scope="col">Finish by</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.map((c) => {
                    const due = dayText(c.due);
                    const current = isOpen && started && target?.position === c.position;
                    return (
                      <tr key={c.position}>
                        <th scope="row">{c.position}. {c.title}</th>
                        <td className="text-right tabular-nums">{c.hours.toFixed(1)}</td>
                        <td className="tabular-nums">{due}</td>
                        <td>
                          {current ? (
                            <span className="ui-status ui-status-open">Current target</span>
                          ) : due < today ? (
                            <span className="text-muted">Should be finished</span>
                          ) : (
                            <span className="text-muted">Coming up</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </>
  );
}

export default function PacingPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Pacing {...props} />
    </Suspense>
  );
}
