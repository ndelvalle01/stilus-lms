import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { can } from "@/lib/entitlements";
import { scoreText } from "@/lib/classrooms";
import { MAX_WEIGHT, assignmentAverages, examAverages } from "@/lib/gradebook";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import { classroomBook } from "@/app/classrooms/book";
import { setWeights } from "@/app/classrooms/actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const cellScore = (n: number | null) => (n === null ? "—" : `${Math.round(n)}%`);

async function Gradebook({ params, searchParams }: Props) {
  const { me, classroom, tabs, isOpen, mine } = await classroomView((await params).id);
  const { ok, error } = await searchParams;
  const { book, rows, average } = await classroomBook(classroom);
  const exams = examAverages(book);
  const assignments = assignmentAverages(book);
  // A share is of everything counted. A student not given an assignment has its share spread over the rest.
  const totalWeight = exams.reduce((n, e) => n + e.weight, 0) + assignments.reduce((n, a) => n + a.weight, 0);
  const share = (w: number) => (totalWeight > 0 ? `${Math.round((w / totalWeight) * 100)}%` : "—");
  const mayEdit = isOpen && mine && (await can(me, "classroom", "update"));
  const passMark = classroom.course.passMark;

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Gradebook"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${isOpen ? "open" : "closed"}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-[90rem] space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-labelledby="grades-heading" className="ui-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="grades-heading" className="text-xl font-bold">{isOpen ? "Grades so far" : "Final grades"}</h2>
            {rows.length > 0 && (
              <a className="ui-btn-ghost text-sm" href={`/classrooms/${classroom.id}/gradebook/export`}>
                Download as CSV
              </a>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            Each exam column is the student&rsquo;s recency-weighted score across their attempts, and each
            assignment column is the grade you gave. The grade is their average, counted by each one&rsquo;s weight.{" "}
            {isOpen
              ? "An exam not yet taken and an assignment not yet graded are left out of the grade so far; “If closed today” counts an exam not taken and an assignment never handed in as zero, which is what closing the classroom saves."
              : "These grades were saved when the classroom was closed, with exams not taken and assignments never handed in counted as zero."}
          </p>
          {rows.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No students are registered yet.</p>
          ) : exams.length + assignments.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              This course has no published exams and no assignments have been set, so there is nothing to grade.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    {exams.map((e) => (
                      <th key={e.id} scope="col" className="text-right">
                        <span className="block text-xs font-normal">Ch {e.chapter}</span>
                        {e.title}
                        <span className="block text-xs font-normal">{e.weight > 0 ? `counts ${share(e.weight)}` : "not counted"}</span>
                      </th>
                    ))}
                    {assignments.map((a) => (
                      <th key={`a${a.id}`} scope="col" className="text-right">
                        <span className="block text-xs font-normal">Assignment · Ch {a.chapter}</span>
                        <a className="ui-link" href={`/classrooms/${classroom.id}/assignments/${a.id}`}>{a.title}</a>
                        <span className="block text-xs font-normal">{a.weight > 0 ? `counts ${share(a.weight)}` : "not counted"}</span>
                      </th>
                    ))}
                    <th scope="col" className="text-right">{isOpen ? "Grade so far" : "Final grade"}</th>
                    {isOpen && <th scope="col" className="text-right">If closed today</th>}
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.learnerId}>
                      <th scope="row">
                        {r.name}
                        <span className="block text-xs font-normal text-muted">{r.email}</span>
                      </th>
                      {exams.map((e) => (
                        <td key={e.id} className="text-right tabular-nums">{cellScore(r.scores.get(e.id) ?? null)}</td>
                      ))}
                      {assignments.map((a) => {
                        const w = r.work.get(a.id);
                        return (
                          <td key={`a${a.id}`} className="text-right tabular-nums">
                            {!w ? (
                              <span className="text-muted" title="Not assigned to this student">n/a</span>
                            ) : w.score !== null ? (
                              cellScore(w.score)
                            ) : (
                              <span className="text-xs text-muted">{w.handedIn ? "to grade" : "not handed in"}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="text-right font-bold tabular-nums">{scoreText(r.shown)}</td>
                      {isOpen && <td className="text-right tabular-nums text-muted">{scoreText(r.finalGrade)}</td>}
                      <td>{r.shown === null ? <span className="text-muted">—</span> : r.shown >= passMark ? "Pass" : "Below pass mark"}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Class average</th>
                    {exams.map((e) => (
                      <td key={e.id} className="text-right tabular-nums">
                        {cellScore(e.average)}
                        <span className="block text-xs text-muted">{e.taken} of {rows.length} taken</span>
                      </td>
                    ))}
                    {assignments.map((a) => (
                      <td key={`a${a.id}`} className="text-right tabular-nums">
                        {cellScore(a.average)}
                        <span className="block text-xs text-muted">{a.graded} of {a.given} graded</span>
                      </td>
                    ))}
                    <td className="text-right font-bold tabular-nums">{scoreText(average)}</td>
                    {isOpen && <td />}
                    <td className="text-muted">Pass mark {passMark}%</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {exams.length + assignments.length > 0 && (
          <section aria-labelledby="weights-heading" className="ui-card p-6">
            <h2 id="weights-heading" className="text-xl font-bold">Weights</h2>
            <p className="mt-1 text-sm text-muted">
              How much each exam and assignment counts toward the grade in this classroom. Only the proportions
              matter: weights of 1, 1 and 2 make the third one half the grade. A weight of 0 leaves one out.
              {!isOpen && " Weights can no longer be changed because the classroom is closed."}
            </p>
            <form action={setWeights} className="mt-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {exams.map((e) => (
                  <label key={e.id} className="block text-sm">
                    <span className="ui-label">Ch {e.chapter}: {e.title}</span>
                    <input
                      name={`weight-${e.id}`}
                      type="number"
                      min={0}
                      max={MAX_WEIGHT}
                      step="any"
                      required
                      defaultValue={e.weight}
                      disabled={!mayEdit}
                      className="ui-input mt-1"
                    />
                    <span className="mt-1 block text-xs text-muted">Now counts {share(e.weight)}</span>
                  </label>
                ))}
                {assignments.map((a) => (
                  <label key={`a${a.id}`} className="block text-sm">
                    <span className="ui-label">Assignment: {a.title}</span>
                    <input
                      name={`aweight-${a.id}`}
                      type="number"
                      min={0}
                      max={MAX_WEIGHT}
                      step="any"
                      required
                      defaultValue={a.weight}
                      disabled={!mayEdit}
                      className="ui-input mt-1"
                    />
                    <span className="mt-1 block text-xs text-muted">Now counts {share(a.weight)}</span>
                  </label>
                ))}
              </div>
              {mayEdit && <button className="ui-btn mt-4">Save weights</button>}
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function GradebookPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Gradebook {...props} />
    </Suspense>
  );
}
