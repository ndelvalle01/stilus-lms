import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { scoreText } from "@/lib/classrooms";
import { collegeRollup, visibleColleges } from "@/lib/colleges";
import type { Tally } from "@/lib/departments";
import Banner from "@/app/Banner";
import { BarList } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { assignDepartments, deleteCollege, placeCollege, updateCollege } from "@/app/colleges/actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const passed = (t: Tally) => (t.graded > 0 ? `${t.passing} of ${t.graded}` : "—");

async function College({ params, searchParams }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const [c] = await collegeRollup(me.organizationId, { id, ...(await visibleColleges(me)) });
  if (!c) notFound();
  const { ok, error } = await searchParams;
  const [mayUpdate, mayAssign, mayDelete] = await Promise.all([
    can(me, "college", "update"),
    can(me, "college", "assign"),
    can(me, "college", "delete"),
  ]);
  const [teachers, allDepartments] = await Promise.all([
    mayUpdate ? prisma.learner.findMany({ where: { OR: [{ role: "DEAN" }, ...(c.dean ? [{ id: c.dean.id }] : [])] }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    mayAssign
      ? prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, collegeId: true, college: { select: { name: true } } } })
      : [],
  ]);
  // Whoever may move colleges between universities can also do it from here.
  const universities = (await can(me, "university", "assign")) ? await prisma.university.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : null;
  const charted = c.departments.filter((d) => d.final.average !== null || d.progress.average !== null);
  const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

  return (
    <>
      <Banner
        crumbs={[{ label: "Colleges", href: "/colleges" }]}
        title={c.name}
        subtitle={`${c.university ? `${c.university.name} · ` : ""}${c.dean ? `Dean: ${c.dean.name}` : "No dean named"} · ${count(c.departments.length, "department")} · ${count(c.courses, "course")} · ${count(c.final.classrooms + c.progress.classrooms, "classroom")}`}
        tabs={[{ label: "← All colleges", href: "/colleges" }, { label: "Departments", href: "/departments" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Final average</dt><dd>{scoreText(c.final.average)}</dd></div>
            <div><dt>Closed classrooms</dt><dd>{c.final.classrooms}</dd></div>
            <div><dt>Students, final</dt><dd>{c.final.students}</dd></div>
            <div><dt>Passed</dt><dd>{passed(c.final)}</dd></div>
            <div><dt>Average in progress</dt><dd>{scoreText(c.progress.average)}</dd></div>
            <div><dt>Open classrooms</dt><dd>{c.progress.classrooms}</dd></div>
            <div><dt>Students, in progress</dt><dd>{c.progress.students}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            Every student counts equally: the college&rsquo;s average is the mean of all the students&rsquo; grades
            in its departments, not the mean of the department averages. Final figures use the grades saved when
            classrooms were closed; in-progress figures use grades so far in open classrooms. Passed means at or
            above the course&rsquo;s pass mark.
          </p>
        </section>

        {charted.length > 0 && (
          <section aria-labelledby="chart-heading" className="ui-card p-6">
            <h2 id="chart-heading" className="text-xl font-bold">Average by department</h2>
            <div className="mt-4">
              <BarList
                label="Average grade by department"
                series={["Final (closed classrooms)", "In progress (open classrooms)"]}
                rows={charted.map((d) => ({
                  key: d.id,
                  label: d.name,
                  sub: `${d.final.classrooms} closed · ${d.progress.classrooms} open`,
                  value: d.final.average,
                  compare: d.progress.average,
                  note: "none closed",
                  href: `/departments/${d.id}`,
                }))}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="departments-heading" className="ui-card p-6">
          <h2 id="departments-heading" className="text-xl font-bold">Departments</h2>
          {c.departments.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No departments are in this college yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Department</th>
                    <th scope="col">Chair</th>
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
                  {c.departments.map((d) => (
                    <tr key={d.id}>
                      <th scope="row"><a className="ui-link" href={`/departments/${d.id}`}>{d.name}</a></th>
                      <td>{d.head?.name ?? <span className="text-muted">—</span>}</td>
                      <td className="text-right tabular-nums">{d.courses.length}</td>
                      <td className="text-right tabular-nums">{d.final.classrooms}</td>
                      <td className="text-right tabular-nums">{d.final.students}</td>
                      <td className="text-right font-bold tabular-nums">{scoreText(d.final.average)}</td>
                      <td className="text-right tabular-nums">{passed(d.final)}</td>
                      <td className="text-right tabular-nums">{d.progress.classrooms}</td>
                      <td className="text-right tabular-nums">{d.progress.students}</td>
                      <td className="text-right tabular-nums">{scoreText(d.progress.average)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{c.name}</th>
                    <td />
                    <td className="text-right tabular-nums">{c.courses}</td>
                    <td className="text-right tabular-nums">{c.final.classrooms}</td>
                    <td className="text-right tabular-nums">{c.final.students}</td>
                    <td className="text-right font-bold tabular-nums">{scoreText(c.final.average)}</td>
                    <td className="text-right tabular-nums">{passed(c.final)}</td>
                    <td className="text-right tabular-nums">{c.progress.classrooms}</td>
                    <td className="text-right tabular-nums">{c.progress.students}</td>
                    <td className="text-right tabular-nums">{scoreText(c.progress.average)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {universities && (
          <section id="place" aria-labelledby="place-heading" className="ui-card scroll-mt-6 p-6">
            <h2 id="place-heading" className="text-xl font-bold">University</h2>
            <p className="mt-1 text-sm text-muted">
              The university this college belongs to. Its departments, courses and classrooms come with it.
            </p>
            {universities.length === 0 ? (
              <p className="mt-3 text-sm">
                There are no universities yet. <a className="ui-link" href="/universities">Create one on the Universities page</a>, then choose it here.
              </p>
            ) : (
              <form action={placeCollege} className="mt-4 flex flex-wrap items-end gap-3">
                <input type="hidden" name="collegeId" value={c.id} />
                <label className="block text-sm">
                  <span className="ui-label">University</span>
                  <select name="universityId" defaultValue={c.university?.id ?? ""} className="ui-input mt-1">
                    <option value="">No university</option>
                    {universities.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </label>
                <button className="ui-btn-ghost">Save university</button>
              </form>
            )}
          </section>
        )}

        {mayUpdate && (
          <section aria-labelledby="details-heading" className="ui-card p-6">
            <h2 id="details-heading" className="text-xl font-bold">Name and dean</h2>
            <p className="mt-1 text-sm text-muted">
              The dean can view every department and classroom of this college, but cannot change classrooms they
              do not teach. Only accounts the Admin has given the Dean role are listed.
            </p>
            <form action={updateCollege} className="mt-4">
              <input type="hidden" name="collegeId" value={c.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="ui-label">College name</span>
                  <input name="name" required maxLength={80} defaultValue={c.name} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Dean of the college</span>
                  <select name="deanId" defaultValue={c.dean?.id ?? ""} className="ui-input mt-1">
                    <option value="">No dean</option>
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

        {mayAssign && (
          <section aria-labelledby="assign-heading" className="ui-card p-6">
            <h2 id="assign-heading" className="text-xl font-bold">Departments in this college</h2>
            <p className="mt-1 text-sm text-muted">
              A department belongs to one college. Ticking a department that is in another college moves it here,
              with its courses and classrooms.
            </p>
            {allDepartments.length === 0 ? (
              <p className="mt-3 text-sm text-muted">There are no departments yet. Set them up on the Departments page.</p>
            ) : (
              <form action={assignDepartments} className="mt-4">
                <input type="hidden" name="collegeId" value={c.id} />
                <div className="ui-checks">
                  {allDepartments.map((d) => (
                    <label key={d.id}>
                      <input type="checkbox" name="department" value={d.id} defaultChecked={d.collegeId === c.id} />
                      <span>
                        {d.name}
                        {d.collegeId !== c.id && <span className="block text-xs text-muted">{d.college?.name ?? "no college"}</span>}
                      </span>
                    </label>
                  ))}
                </div>
                <button className="ui-btn mt-4">Save departments</button>
              </form>
            )}
          </section>
        )}

        {mayDelete && (
          <section aria-labelledby="delete-heading" className="ui-card p-6">
            <h2 id="delete-heading" className="text-xl font-bold">Delete the college</h2>
            <p className="mt-1 text-sm text-muted">
              Its departments, courses, classrooms and results are kept; the departments are left without a college.
            </p>
            <form action={deleteCollege} className="mt-4 flex flex-wrap items-center gap-4">
              <input type="hidden" name="collegeId" value={c.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" required />
                <span>I want to delete this college.</span>
              </label>
              <button className="ui-btn-ghost">Delete college</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function CollegePage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <College {...props} />
    </Suspense>
  );
}
