import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { dayText, scoreText } from "@/lib/classrooms";
import { departmentRollup, visibleDepartments, type Tally } from "@/lib/departments";
import Banner from "@/app/Banner";
import { BarList } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { assignCourses, deleteDepartment, placeDepartment, updateDepartment } from "@/app/departments/actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const passed = (t: Tally) => (t.graded > 0 ? `${t.passing} of ${t.graded}` : "—");

async function Department({ params, searchParams }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const [d] = await departmentRollup(me.organizationId, { id, ...(await visibleDepartments(me)) });
  if (!d) notFound();
  const { ok, error } = await searchParams;
  const [mayUpdate, mayAssign, mayDelete] = await Promise.all([
    can(me, "department", "update"),
    can(me, "department", "assign"),
    can(me, "department", "delete"),
  ]);
  const [teachers, allCourses] = await Promise.all([
    mayUpdate ? prisma.learner.findMany({ where: { OR: [{ role: "CHAIR" }, ...(d.head ? [{ id: d.head.id }] : [])] }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    mayAssign
      ? prisma.course
          .findMany({
            orderBy: { title: "asc" },
            select: {
              id: true,
              title: true,
              departments: { where: { organizationId: me.organizationId }, select: { departmentId: true, department: { select: { name: true } } } },
            },
          })
          // Each organization files a course under at most one of its departments.
          .then((rows) => rows.map((c) => ({ id: c.id, title: c.title, departmentId: c.departments[0]?.departmentId ?? null, department: c.departments[0]?.department ?? null })))
      : [],
  ]);
  // Whoever may move departments between colleges can also do it from here.
  const colleges = (await can(me, "college", "assign")) ? await prisma.college.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : null;
  const classrooms = d.courses.flatMap((c) => c.classrooms);
  const charted = d.courses.filter((c) => c.final.average !== null || c.progress.average !== null);

  return (
    <>
      <Banner
        crumbs={[{ label: "Departments", href: "/departments" }]}
        title={d.name}
        subtitle={`${d.college ? `${d.college.name} · ` : ""}${d.head ? `Chair: ${d.head.name}` : "No chair named"} · ${d.courses.length} ${d.courses.length === 1 ? "course" : "courses"} · ${classrooms.length} ${classrooms.length === 1 ? "classroom" : "classrooms"}`}
        tabs={[{ label: "← All departments", href: "/departments" }, { label: "Classrooms", href: "/classrooms" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Final average</dt><dd>{scoreText(d.final.average)}</dd></div>
            <div><dt>Closed classrooms</dt><dd>{d.final.classrooms}</dd></div>
            <div><dt>Students, final</dt><dd>{d.final.students}</dd></div>
            <div><dt>Passed</dt><dd>{passed(d.final)}</dd></div>
            <div><dt>Average in progress</dt><dd>{scoreText(d.progress.average)}</dd></div>
            <div><dt>Open classrooms</dt><dd>{d.progress.classrooms}</dd></div>
            <div><dt>Students, in progress</dt><dd>{d.progress.students}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            Every student counts equally: an average here is the mean of all the students&rsquo; grades below it,
            not the mean of the classroom averages. Final figures use the grades saved when classrooms were closed;
            in-progress figures use grades so far in open classrooms, and students with no exam taken yet have no
            grade and are left out. Passed means at or above the course&rsquo;s pass mark.
          </p>
        </section>

        {charted.length > 0 && (
          <section aria-labelledby="chart-heading" className="ui-card p-6">
            <h2 id="chart-heading" className="text-xl font-bold">Average by course</h2>
            <div className="mt-4">
              <BarList
                label="Average grade by course"
                series={["Final (closed classrooms)", "In progress (open classrooms)"]}
                rows={charted.map((c) => ({
                  key: c.id,
                  label: c.title,
                  sub: `${c.final.classrooms} closed · ${c.progress.classrooms} open · pass mark ${c.passMark}%`,
                  value: c.final.average,
                  compare: c.progress.average,
                  note: "none closed",
                }))}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="courses-heading" className="ui-card p-6">
          <h2 id="courses-heading" className="text-xl font-bold">Courses</h2>
          {d.courses.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No courses are in this department yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Course</th>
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
                  {d.courses.map((c) => (
                    <tr key={c.id}>
                      <th scope="row">{c.title}</th>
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
                    <th scope="row">{d.name}</th>
                    <td className="text-right tabular-nums">{d.final.classrooms}</td>
                    <td className="text-right tabular-nums">{d.final.students}</td>
                    <td className="text-right font-bold tabular-nums">{scoreText(d.final.average)}</td>
                    <td className="text-right tabular-nums">{passed(d.final)}</td>
                    <td className="text-right tabular-nums">{d.progress.classrooms}</td>
                    <td className="text-right tabular-nums">{d.progress.students}</td>
                    <td className="text-right tabular-nums">{scoreText(d.progress.average)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="rooms-heading" className="ui-card p-6">
          <h2 id="rooms-heading" className="text-xl font-bold">Classrooms</h2>
          {classrooms.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No classroom has been opened for this department&rsquo;s courses yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Classroom</th>
                    <th scope="col">Course</th>
                    <th scope="col">Teacher</th>
                    <th scope="col">Start</th>
                    <th scope="col">End</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-right">Class size</th>
                    <th scope="col" className="text-right">Class average</th>
                  </tr>
                </thead>
                <tbody>
                  {classrooms.map((r) => (
                    <tr key={r.id}>
                      <th scope="row"><a className="ui-link" href={`/classrooms/${r.id}`}>{r.name}</a>{r.code && <span className="block font-mono text-xs font-normal text-muted">{r.code}</span>}</th>
                      <td>{r.courseTitle}</td>
                      <td>{r.teacher}</td>
                      <td className="tabular-nums">{dayText(r.startDate)}</td>
                      <td className="tabular-nums">{dayText(r.endDate)}</td>
                      <td><span className={`ui-status ui-status-${r.status === "OPEN" ? "open" : "closed"}`}>{r.status === "OPEN" ? "Open" : "Closed"}</span></td>
                      <td className="text-right tabular-nums">{r.size}</td>
                      <td className="text-right tabular-nums">{scoreText(r.average)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {colleges && (
          <section id="place" aria-labelledby="place-heading" className="ui-card scroll-mt-6 p-6">
            <h2 id="place-heading" className="text-xl font-bold">College</h2>
            <p className="mt-1 text-sm text-muted">
              The college this department belongs to. Its courses and classrooms come with it.
            </p>
            {colleges.length === 0 ? (
              <p className="mt-3 text-sm">
                There are no colleges yet. <a className="ui-link" href="/colleges">Create one on the Colleges page</a>, then choose it here.
              </p>
            ) : (
              <form action={placeDepartment} className="mt-4 flex flex-wrap items-end gap-3">
                <input type="hidden" name="departmentId" value={d.id} />
                <label className="block text-sm">
                  <span className="ui-label">College</span>
                  <select name="collegeId" defaultValue={d.college?.id ?? ""} className="ui-input mt-1">
                    <option value="">No college</option>
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <button className="ui-btn-ghost">Save college</button>
              </form>
            )}
          </section>
        )}

        {mayUpdate && (
          <section aria-labelledby="details-heading" className="ui-card p-6">
            <h2 id="details-heading" className="text-xl font-bold">Name and chair</h2>
            <p className="mt-1 text-sm text-muted">
              The chair can view every classroom of this department, with its gradebook, charts and pacing, but
              cannot change classrooms they do not teach. Only accounts the Admin has given the Department Chair
              role are listed.
            </p>
            <form action={updateDepartment} className="mt-4">
              <input type="hidden" name="departmentId" value={d.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="ui-label">Department name</span>
                  <input name="name" required maxLength={80} defaultValue={d.name} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Department chair</span>
                  <select name="headId" defaultValue={d.head?.id ?? ""} className="ui-input mt-1">
                    <option value="">No chair</option>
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
            <h2 id="assign-heading" className="text-xl font-bold">Courses in this department</h2>
            <p className="mt-1 text-sm text-muted">
              A course belongs to one department. Ticking a course that is in another department moves it here,
              and its classrooms move with it.
            </p>
            <form action={assignCourses} className="mt-4">
              <input type="hidden" name="departmentId" value={d.id} />
              <div className="ui-checks">
                {allCourses.map((c) => (
                  <label key={c.id}>
                    <input type="checkbox" name="course" value={c.id} defaultChecked={c.departmentId === d.id} />
                    <span>
                      {c.title}
                      {c.departmentId !== d.id && (
                        <span className="block text-xs text-muted">{c.department?.name ?? "no department"}</span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
              <button className="ui-btn mt-4">Save courses</button>
            </form>
          </section>
        )}

        {mayDelete && (
          <section aria-labelledby="delete-heading" className="ui-card p-6">
            <h2 id="delete-heading" className="text-xl font-bold">Delete the department</h2>
            <p className="mt-1 text-sm text-muted">
              Its courses, classrooms and results are kept; the courses are left without a department.
            </p>
            <form action={deleteDepartment} className="mt-4 flex flex-wrap items-center gap-4">
              <input type="hidden" name="departmentId" value={d.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" required />
                <span>I want to delete this department.</span>
              </label>
              <button className="ui-btn-ghost">Delete department</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function DepartmentPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Department {...props} />
    </Suspense>
  );
}
