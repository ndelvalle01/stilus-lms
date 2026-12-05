import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { scoreText } from "@/lib/classrooms";
import { universityRollup, visibleUniversities } from "@/lib/universities";
import type { Tally } from "@/lib/departments";
import Banner from "@/app/Banner";
import { BarList } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { assignColleges, deleteUniversity, saveStatements, updateUniversity } from "@/app/universities/actions";
import { MAX_STATEMENTS } from "@/lib/syllabus";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const passed = (t: Tally) => (t.graded > 0 ? `${t.passing} of ${t.graded}` : "—");

async function University({ params, searchParams }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const [u] = await universityRollup(me.organizationId, { id, ...(await visibleUniversities(me)) });
  if (!u) notFound();
  const { ok, error } = await searchParams;
  const statements = (await prisma.university.findUnique({ where: { id: u.id }, select: { syllabusStatements: true } }))?.syllabusStatements ?? "";
  const [mayUpdate, mayAssign, mayDelete] = await Promise.all([
    can(me, "university", "update"),
    can(me, "university", "assign"),
    can(me, "university", "delete"),
  ]);
  const [teachers, allColleges] = await Promise.all([
    mayUpdate ? prisma.learner.findMany({ where: { OR: [{ role: "PRESIDENT" }, ...(u.president ? [{ id: u.president.id }] : [])] }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    mayAssign
      ? prisma.college.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, universityId: true, university: { select: { name: true } } } })
      : [],
  ]);
  const charted = u.colleges.filter((c) => c.final.average !== null || c.progress.average !== null);
  const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  const departments = u.colleges.flatMap((c) => c.departments.map((d) => ({ ...d, collegeName: c.name })));

  return (
    <>
      <Banner
        crumbs={[{ label: "Universities", href: "/universities" }]}
        title={u.name}
        subtitle={`${u.president ? `President: ${u.president.name}` : "No president named"} · ${count(u.colleges.length, "college")} · ${count(u.departments, "department")} · ${count(u.courses, "course")} · ${count(u.final.classrooms + u.progress.classrooms, "classroom")}`}
        tabs={[{ label: "← All universities", href: "/universities" }, { label: "Colleges", href: "/colleges" }, { label: "Departments", href: "/departments" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Final average</dt><dd>{scoreText(u.final.average)}</dd></div>
            <div><dt>Closed classrooms</dt><dd>{u.final.classrooms}</dd></div>
            <div><dt>Students, final</dt><dd>{u.final.students}</dd></div>
            <div><dt>Passed</dt><dd>{passed(u.final)}</dd></div>
            <div><dt>Average in progress</dt><dd>{scoreText(u.progress.average)}</dd></div>
            <div><dt>Open classrooms</dt><dd>{u.progress.classrooms}</dd></div>
            <div><dt>Students, in progress</dt><dd>{u.progress.students}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            Every student counts equally: the university&rsquo;s average is the mean of all the students&rsquo;
            grades in its colleges, not the mean of the college averages. Final figures use the grades saved when
            classrooms were closed; in-progress figures use grades so far in open classrooms. Passed means at or
            above the course&rsquo;s pass mark.
          </p>
        </section>

        {charted.length > 0 && (
          <section aria-labelledby="chart-heading" className="ui-card p-6">
            <h2 id="chart-heading" className="text-xl font-bold">Average by college</h2>
            <div className="mt-4">
              <BarList
                label="Average grade by college"
                series={["Final (closed classrooms)", "In progress (open classrooms)"]}
                rows={charted.map((c) => ({
                  key: c.id,
                  label: c.name,
                  sub: `${count(c.departments.length, "department")} · ${c.final.classrooms} closed · ${c.progress.classrooms} open`,
                  value: c.final.average,
                  compare: c.progress.average,
                  note: "none closed",
                  href: `/colleges/${c.id}`,
                }))}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="colleges-heading" className="ui-card p-6">
          <h2 id="colleges-heading" className="text-xl font-bold">Colleges</h2>
          {u.colleges.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No colleges are in this university yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">College</th>
                    <th scope="col">Dean</th>
                    <th scope="col" className="text-right">Departments</th>
                    <th scope="col" className="text-right">Courses</th>
                    <th scope="col" className="text-right">Closed classrooms</th>
                    <th scope="col" className="text-right">Students</th>
                    <th scope="col" className="text-right">Final average</th>
                    <th scope="col" className="text-right">Passed</th>
                    <th scope="col" className="text-right">Open classrooms</th>
                    <th scope="col" className="text-right">Students</th>
                    <th scope="col" className="text-right">Average in progress</th>
                  </tr>
                </thead>
                <tbody>
                  {u.colleges.map((c) => (
                    <tr key={c.id}>
                      <th scope="row"><a className="ui-link" href={`/colleges/${c.id}`}>{c.name}</a></th>
                      <td>{c.dean?.name ?? <span className="text-muted">—</span>}</td>
                      <td className="text-right tabular-nums">{c.departments.length}</td>
                      <td className="text-right tabular-nums">{c.courses}</td>
                      <td className="text-right tabular-nums">{c.final.classrooms}</td>
                      <td className="text-right tabular-nums">{c.final.students}</td>
                      <td className="text-right font-bold tabular-nums">{scoreText(c.final.average)}</td>
                      <td className="text-right tabular-nums">{passed(c.final)}</td>
                      <td className="text-right tabular-nums">{c.progress.classrooms}</td>
                      <td className="text-right tabular-nums">{c.progress.students}</td>
                      <td className="text-right tabular-nums">{scoreText(c.progress.average)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{u.name}</th>
                    <td />
                    <td className="text-right tabular-nums">{u.departments}</td>
                    <td className="text-right tabular-nums">{u.courses}</td>
                    <td className="text-right tabular-nums">{u.final.classrooms}</td>
                    <td className="text-right tabular-nums">{u.final.students}</td>
                    <td className="text-right font-bold tabular-nums">{scoreText(u.final.average)}</td>
                    <td className="text-right tabular-nums">{passed(u.final)}</td>
                    <td className="text-right tabular-nums">{u.progress.classrooms}</td>
                    <td className="text-right tabular-nums">{u.progress.students}</td>
                    <td className="text-right tabular-nums">{scoreText(u.progress.average)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {departments.length > 0 && (
          <section aria-labelledby="departments-heading" className="ui-card p-6">
            <h2 id="departments-heading" className="text-xl font-bold">Departments</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Department</th>
                    <th scope="col">College</th>
                    <th scope="col" className="text-right">Courses</th>
                    <th scope="col" className="text-right">Closed classrooms</th>
                    <th scope="col" className="text-right">Final average</th>
                    <th scope="col" className="text-right">Open classrooms</th>
                    <th scope="col" className="text-right">Average in progress</th>
                  </tr>
                </thead>
                <tbody>
                  {departments.map((d) => (
                    <tr key={d.id}>
                      <th scope="row"><a className="ui-link" href={`/departments/${d.id}`}>{d.name}</a></th>
                      <td>{d.collegeName}</td>
                      <td className="text-right tabular-nums">{d.courses.length}</td>
                      <td className="text-right tabular-nums">{d.final.classrooms}</td>
                      <td className="text-right font-bold tabular-nums">{scoreText(d.final.average)}</td>
                      <td className="text-right tabular-nums">{d.progress.classrooms}</td>
                      <td className="text-right tabular-nums">{scoreText(d.progress.average)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {mayUpdate && (
          <section aria-labelledby="details-heading" className="ui-card p-6">
            <h2 id="details-heading" className="text-xl font-bold">Name and president</h2>
            <p className="mt-1 text-sm text-muted">
              The president can view every college, department and classroom of this university, but cannot change
              classrooms they do not teach. Only accounts the Admin has given the President role are listed.
            </p>
            <form action={updateUniversity} className="mt-4">
              <input type="hidden" name="universityId" value={u.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="ui-label">University name</span>
                  <input name="name" required maxLength={80} defaultValue={u.name} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">President</span>
                  <select name="presidentId" defaultValue={u.president?.id ?? ""} className="ui-input mt-1">
                    <option value="">No president</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button className="ui-btn-ghost mt-4">Save</button>
            </form>
          </section>
        )}

        {mayUpdate && (
          <section id="statements" aria-labelledby="statements-heading" className="ui-card scroll-mt-6 p-6">
            <h2 id="statements-heading" className="text-xl font-bold">Syllabus statements</h2>
            <p className="mt-1 text-sm text-muted">
              Written once here and shown at the end of every classroom syllabus in this university: academic
              integrity, accommodations, attendance and the like. Leave a blank line between statements; a short
              line on its own becomes a heading.
            </p>
            <form action={saveStatements} className="mt-4">
              <input type="hidden" name="universityId" value={u.id} />
              <label className="block text-sm">
                <span className="sr-only">Syllabus statements</span>
                <textarea name="syllabusStatements" rows={10} maxLength={MAX_STATEMENTS} defaultValue={statements} className="ui-input" />
              </label>
              <button className="ui-btn-ghost mt-4">Save statements</button>
            </form>
          </section>
        )}

        {mayAssign && (
          <section aria-labelledby="assign-heading" className="ui-card p-6">
            <h2 id="assign-heading" className="text-xl font-bold">Colleges in this university</h2>
            <p className="mt-1 text-sm text-muted">
              A college belongs to one university. Ticking a college that is in another university moves it here,
              with its departments, courses and classrooms.
            </p>
            {allColleges.length === 0 ? (
              <p className="mt-3 text-sm text-muted">There are no colleges yet. Set them up on the Colleges page.</p>
            ) : (
              <form action={assignColleges} className="mt-4">
                <input type="hidden" name="universityId" value={u.id} />
                <div className="ui-checks">
                  {allColleges.map((c) => (
                    <label key={c.id}>
                      <input type="checkbox" name="college" value={c.id} defaultChecked={c.universityId === u.id} />
                      <span>
                        {c.name}
                        {c.universityId !== u.id && <span className="block text-xs text-muted">{c.university?.name ?? "no university"}</span>}
                      </span>
                    </label>
                  ))}
                </div>
                <button className="ui-btn mt-4">Save colleges</button>
              </form>
            )}
          </section>
        )}

        {mayDelete && (
          <section aria-labelledby="delete-heading" className="ui-card p-6">
            <h2 id="delete-heading" className="text-xl font-bold">Delete the university</h2>
            <p className="mt-1 text-sm text-muted">
              Its colleges, departments, courses, classrooms and results are kept; the colleges are left without a
              university.
            </p>
            <form action={deleteUniversity} className="mt-4 flex flex-wrap items-center gap-4">
              <input type="hidden" name="universityId" value={u.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" required />
                <span>I want to delete this university.</span>
              </label>
              <button className="ui-btn-ghost">Delete university</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function UniversityPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <University {...props} />
    </Suspense>
  );
}
