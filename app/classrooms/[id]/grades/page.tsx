import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { scoreText } from "@/lib/classrooms";
import { examAverages } from "@/lib/gradebook";
import Banner from "@/app/Banner";
import { BarList, GradeHistogram } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import { classroomBook } from "@/app/classrooms/book";

type Props = { params: Promise<{ id: string }> };

async function Grades({ params }: Props) {
  const { classroom, tabs, isOpen } = await classroomView((await params).id);
  const { book, rows, average, expected, started } = await classroomBook(classroom);
  const passMark = classroom.course.passMark;
  const graded = rows.filter((r) => r.shown !== null);
  const passing = graded.filter((r) => (r.shown ?? 0) >= passMark).length;
  const flagged = rows.filter((r) => r.flags.length > 0);
  const exams = examAverages(book);
  const byGrade = [...rows].sort((a, b) => (b.shown ?? -1) - (a.shown ?? -1));
  const base = `/classrooms/${classroom.id}`;

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: base }]}
        title="Grades and charts"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${isOpen ? "open" : "closed"}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>{isOpen ? "Class size" : "Final class size"}</dt><dd>{isOpen ? rows.length : (classroom.finalClassSize ?? rows.length)}</dd></div>
            <div><dt>{isOpen ? "Class average so far" : "End of class average"}</dt><dd>{scoreText(average)}</dd></div>
            <div><dt>At or above {passMark}%</dt><dd>{passing} of {graded.length}</dd></div>
            <div><dt>Class time elapsed</dt><dd>{Math.round(expected * 100)}%</dd></div>
            {isOpen && <div><dt>Need attention</dt><dd>{flagged.length}</dd></div>}
          </dl>
          <p className="mt-4 text-xs text-muted">
            {isOpen
              ? "Figures as they stand today; they move as students read and take exams."
              : "Grades are the ones saved when the classroom was closed."}{" "}
            Every number charted here is also in the <a className="ui-link" href={`${base}/gradebook`}>gradebook</a>,
            which can be downloaded.
          </p>
        </section>

        {rows.length === 0 ? (
          <p className="ui-card p-6 text-sm text-muted">No students are registered yet, so there is nothing to chart.</p>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-2">
              <section aria-labelledby="dist-heading" className="ui-card p-6">
                <h2 id="dist-heading" className="text-xl font-bold">How grades are spread</h2>
                <p className="mt-1 text-sm text-muted">
                  Students in each ten-point band of {isOpen ? "grade so far" : "final grade"}.
                  {graded.length < rows.length && ` ${rows.length - graded.length} with no grade yet are not shown.`}
                </p>
                <div className="mt-4">
                  {graded.length === 0 ? (
                    <p className="text-sm text-muted">No student has taken an exam yet.</p>
                  ) : (
                    <GradeHistogram grades={graded.map((r) => r.shown ?? 0)} passMark={passMark} />
                  )}
                </div>
              </section>

              <section aria-labelledby="exam-heading" className="ui-card p-6">
                <h2 id="exam-heading" className="text-xl font-bold">Class average on each exam</h2>
                <p className="mt-1 text-sm text-muted">Over the students who have taken the exam. A low bar points at a chapter to revisit.</p>
                <div className="mt-4">
                  {exams.length === 0 ? (
                    <p className="text-sm text-muted">This course has no published exams yet.</p>
                  ) : (
                    <BarList
                      label="Class average on each exam"
                      mark={{ value: passMark, label: `Pass mark ${passMark}%` }}
                      rows={exams.map((e) => ({
                        key: e.id,
                        label: e.title,
                        sub: `Chapter ${e.chapter} · taken by ${e.taken} of ${rows.length}`,
                        value: e.average,
                        note: "not taken",
                      }))}
                    />
                  )}
                </div>
              </section>
            </div>

            <section aria-labelledby="student-heading" className="ui-card p-6">
              <h2 id="student-heading" className="text-xl font-bold">{isOpen ? "Grade so far, by student" : "Final grade, by student"}</h2>
              <p className="mt-1 text-sm text-muted">Highest first.</p>
              <div className="mt-4">
                <BarList
                  label="Grade by student"
                  mark={{ value: passMark, label: `Pass mark ${passMark}%` }}
                  rows={byGrade.map((r) => ({
                    key: r.learnerId,
                    label: r.name,
                    sub: `${r.examsTaken} of ${exams.filter((e) => e.weight > 0).length} exams taken`,
                    value: r.shown,
                    note: "no grade",
                  }))}
                />
              </div>
            </section>

            <section aria-labelledby="progress-heading" className="ui-card p-6">
              <h2 id="progress-heading" className="text-xl font-bold">Progress through the course</h2>
              <p className="mt-1 text-sm text-muted">
                The share of the course&rsquo;s study hours each student has behind them, against where the class
                dates say they should be{isOpen ? " today" : " at closing"}. Details are on the{" "}
                <a className="ui-link" href={`${base}/pacing`}>Pacing</a> page.
              </p>
              <div className="mt-4">
                <BarList
                  label="Progress through the course by student"
                  mark={started ? { value: expected * 100, label: `Expected ${isOpen ? "today" : "at closing"} ${Math.round(expected * 100)}%` } : undefined}
                  rows={rows.map((r) => ({
                    key: r.learnerId,
                    label: r.name,
                    sub: r.flags.length > 0 ? r.flags.join(" · ") : undefined,
                    value: r.pace.progress * 100,
                  }))}
                />
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}

export default function GradesPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Grades {...props} />
    </Suspense>
  );
}
