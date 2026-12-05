import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { scoreText } from "@/lib/classrooms";
import { SUGGESTED_COLLEGES, collegeRollup, visibleColleges } from "@/lib/colleges";
import type { Tally } from "@/lib/departments";
import Banner from "@/app/Banner";
import { BarList } from "@/app/Charts";
import { PanelsSkeleton } from "@/app/Skeletons";
import { createCollege, setUpSuggestedColleges } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };

const passed = (t: Tally) => (t.graded > 0 ? `${t.passing} of ${t.graded}` : "—");

async function Colleges({ searchParams }: Props) {
  const me = await requireLearner();
  const [seeAll, mayCreate, mayAssign] = await Promise.all([
    can(me, "college", "read"),
    can(me, "college", "create"),
    can(me, "college", "assign"),
  ]);
  const lines = await collegeRollup(me.organizationId, await visibleColleges(me));
  if (!seeAll && lines.length === 0) notFound(); // neither allowed to see colleges nor the dean of one
  const { ok, error } = await searchParams;
  const [departments, unplaced] = seeAll
    ? await Promise.all([prisma.department.count(), prisma.department.count({ where: { collegeId: null } })])
    : [0, 0];
  const charted = lines.filter((c) => c.final.average !== null || c.progress.average !== null);

  return (
    <>
      <Banner
        crumbs={[{ label: "Campus", href: "/campus" }]}
        title="Colleges"
        subtitle="Related departments grouped into colleges, with results rolled up from students to classrooms, courses, departments and colleges."
        tabs={[{ label: "⌂ Course Library", href: "/" }, { label: "Departments", href: "/departments" }, { label: "Classrooms", href: "/classrooms" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {charted.length > 0 && (
          <section aria-labelledby="chart-heading" className="ui-card p-6">
            <h2 id="chart-heading" className="text-xl font-bold">College averages</h2>
            <p className="mt-1 text-sm text-muted">
              The mean grade of every student in the college&rsquo;s classrooms, each student counted once per
              classroom they are in.
            </p>
            <div className="mt-4">
              <BarList
                label="Average grade by college"
                series={["Final (closed classrooms)", "In progress (open classrooms)"]}
                rows={charted.map((c) => ({
                  key: c.id,
                  label: c.name,
                  sub: `${c.departments.length} ${c.departments.length === 1 ? "department" : "departments"} · ${c.final.classrooms} closed · ${c.progress.classrooms} open`,
                  value: c.final.average,
                  compare: c.progress.average,
                  note: "none closed",
                  href: `/colleges/${c.id}`,
                }))}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="list-heading" className="ui-card p-6">
          <h2 id="list-heading" className="text-xl font-bold">{seeAll ? "All colleges" : "Your colleges"}</h2>
          <p className="mt-1 text-sm text-muted">
            Final figures come from closed classrooms and use the grades saved at closing. In-progress figures come
            from open classrooms and use grades so far, so they move.
          </p>
          {lines.length === 0 ? (
            <p className="mt-4 text-sm text-muted">There are no colleges yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">College</th>
                    <th scope="col">University</th>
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
                  {lines.map((c) => (
                    <tr key={c.id}>
                      <th scope="row"><a className="ui-link" href={`/colleges/${c.id}`}>{c.name}</a></th>
                      <td>{c.university?.name ?? <span className="text-muted">—</span>}</td>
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
              </table>
            </div>
          )}
        </section>

        {seeAll && (mayCreate || unplaced > 0) && (
          <section aria-labelledby="manage-heading" className="ui-card p-6">
            <h2 id="manage-heading" className="text-xl font-bold">Set up colleges</h2>
            <p className="mt-1 text-sm text-muted">
              {departments === 0
                ? "There are no departments yet. Set up departments first, on the Departments page."
                : unplaced === 0
                  ? "Every department is in a college."
                  : `${unplaced} ${unplaced === 1 ? "department has" : "departments have"} no college, so ${unplaced === 1 ? "its" : "their"} results do not roll up to one yet.`}
            </p>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              {mayCreate && mayAssign && unplaced > 0 && (
                <form action={setUpSuggestedColleges}>
                  <h3 className="font-bold">Suggested colleges</h3>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
                    {Object.entries(SUGGESTED_COLLEGES).map(([name, members]) => (
                      <li key={name}>
                        <strong>{name}:</strong> {members.map((m) => m.replace(/ Department$/, "")).join(", ")}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-muted">
                    Creates the colleges that have a department to hold and places every department that has none.
                    You can rename colleges and move departments afterwards.
                  </p>
                  <button className="ui-btn mt-3">Set up suggested colleges</button>
                </form>
              )}
              {mayCreate && (
                <form action={createCollege}>
                  <h3 className="font-bold">A new college</h3>
                  <label className="mt-1 block text-sm">
                    <span className="ui-label">College name</span>
                    <input name="name" required maxLength={80} className="ui-input mt-1" placeholder="College of Engineering" />
                  </label>
                  <button className="ui-btn-ghost mt-3">Create college</button>
                </form>
              )}
            </div>
          </section>
        )}
      </main>
    </>
  );
}

export default function CollegesPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Colleges {...props} />
    </Suspense>
  );
}
