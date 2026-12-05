import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { scoreText } from "@/lib/classrooms";
import { departmentRollup, visibleDepartments, type Tally } from "@/lib/departments";
import { deanOfAny } from "@/lib/colleges";
import Banner from "@/app/Banner";
import { BarList } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { createDepartment, setUpDepartments } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };

const passed = (t: Tally) => (t.graded > 0 ? `${t.passing} of ${t.graded}` : "—");

async function Departments({ searchParams }: Props) {
  const me = await requireLearner();
  const where = await visibleDepartments(me);
  const [seeAll, mayCreate, mayAssign] = await Promise.all([
    can(me, "department", "read"),
    can(me, "department", "create"),
    can(me, "department", "assign"),
  ]);
  const lines = await departmentRollup(me.organizationId, where);
  const seeColleges = (await can(me, "college", "read")) || (await deanOfAny(me));
  if (!seeAll && lines.length === 0) notFound(); // neither allowed to see departments nor the head of one
  const { ok, error } = await searchParams;
  const unplaced = seeAll ? await prisma.course.count({ where: { departments: { none: { organizationId: me.organizationId } } } }) : 0;
  const charted = lines.filter((d) => d.final.average !== null || d.progress.average !== null);

  return (
    <>
      <Banner
        crumbs={[{ label: "Campus", href: "/campus" }]}
        title="Departments"
        subtitle="Courses grouped into departments, with results rolled up from students to classrooms, courses and departments."
        tabs={[{ label: "⌂ Course Library", href: "/" }, { label: "Classrooms", href: "/classrooms" }, ...(seeColleges ? [{ label: "Colleges", href: "/colleges" }] : [])]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {charted.length > 0 && (
          <section aria-labelledby="chart-heading" className="ui-card p-6">
            <h2 id="chart-heading" className="text-xl font-bold">Department averages</h2>
            <p className="mt-1 text-sm text-muted">
              The mean grade of every student in the department&rsquo;s classrooms, each student counted once per
              classroom they are in.
            </p>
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

        <section aria-labelledby="list-heading" className="ui-card p-6">
          <h2 id="list-heading" className="text-xl font-bold">{seeAll ? "All departments" : "Your departments"}</h2>
          <p className="mt-1 text-sm text-muted">
            Final figures come from closed classrooms and use the grades saved at closing. In-progress figures come
            from open classrooms and use grades so far, so they move.
          </p>
          {lines.length === 0 ? (
            <p className="mt-4 text-sm text-muted">There are no departments yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Department</th>
                    <th scope="col">College</th>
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
                  {lines.map((d) => (
                    <tr key={d.id}>
                      <th scope="row"><a className="ui-link" href={`/departments/${d.id}`}>{d.name}</a></th>
                      <td>{d.college?.name ?? <span className="text-muted">—</span>}</td>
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
              </table>
            </div>
          )}
        </section>

        {(mayCreate || unplaced > 0) && seeAll && (
          <section aria-labelledby="manage-heading" className="ui-card p-6">
            <h2 id="manage-heading" className="text-xl font-bold">Set up departments</h2>
            <p className="mt-1 text-sm text-muted">
              {unplaced === 0
                ? "Every course is in a department."
                : `${unplaced} ${unplaced === 1 ? "course has" : "courses have"} no department, so ${unplaced === 1 ? "its" : "their"} classrooms do not roll up anywhere yet.`}
            </p>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              {mayCreate && mayAssign && unplaced > 0 && (
                <form action={setUpDepartments}>
                  <h3 className="font-bold">From the Course Library subjects</h3>
                  <p className="mt-1 text-sm text-muted">
                    Creates a department for each subject (Science Department, Nursing Department, and so on) and
                    places every course that has none. Existing departments and placed courses are left alone.
                  </p>
                  <button className="ui-btn mt-3">Set up from subjects</button>
                </form>
              )}
              {mayCreate && (
                <form action={createDepartment}>
                  <h3 className="font-bold">A new department</h3>
                  <label className="mt-1 block text-sm">
                    <span className="ui-label">Department name</span>
                    <input name="name" required maxLength={80} className="ui-input mt-1" placeholder="Health Sciences Department" />
                  </label>
                  <button className="ui-btn-ghost mt-3">Create department</button>
                </form>
              )}
            </div>
          </section>
        )}
      </main>
    </>
  );
}

export default function DepartmentsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Departments {...props} />
    </Suspense>
  );
}
