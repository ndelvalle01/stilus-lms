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
import { createUniversity } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };

const passed = (t: Tally) => (t.graded > 0 ? `${t.passing} of ${t.graded}` : "—");

async function Universities({ searchParams }: Props) {
  const me = await requireLearner();
  const [seeAll, mayCreate, mayAssign] = await Promise.all([
    can(me, "university", "read"),
    can(me, "university", "create"),
    can(me, "university", "assign"),
  ]);
  const lines = await universityRollup(me.organizationId, await visibleUniversities(me));
  if (!seeAll && lines.length === 0) notFound(); // neither allowed to see universities nor the president of one
  const { ok, error } = await searchParams;
  const [colleges, unplaced] = seeAll
    ? await Promise.all([prisma.college.count(), prisma.college.count({ where: { universityId: null } })])
    : [0, 0];
  const charted = lines.filter((u) => u.final.average !== null || u.progress.average !== null);

  return (
    <>
      <Banner
        crumbs={[{ label: "Campus", href: "/campus" }]}
        title="Universities"
        subtitle="Colleges grouped into universities: the top of the roll-up from students to classrooms, courses, departments, colleges and universities."
        tabs={[
          { label: "⌂ Course Library", href: "/" },
          { label: "Colleges", href: "/colleges" },
          { label: "Departments", href: "/departments" },
          { label: "Classrooms", href: "/classrooms" },
        ]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {charted.length > 0 && (
          <section aria-labelledby="chart-heading" className="ui-card p-6">
            <h2 id="chart-heading" className="text-xl font-bold">University averages</h2>
            <p className="mt-1 text-sm text-muted">
              The mean grade of every student in the university&rsquo;s classrooms, each student counted once per
              classroom they are in.
            </p>
            <div className="mt-4">
              <BarList
                label="Average grade by university"
                series={["Final (closed classrooms)", "In progress (open classrooms)"]}
                rows={charted.map((u) => ({
                  key: u.id,
                  label: u.name,
                  sub: `${u.colleges.length} ${u.colleges.length === 1 ? "college" : "colleges"} · ${u.final.classrooms} closed · ${u.progress.classrooms} open`,
                  value: u.final.average,
                  compare: u.progress.average,
                  note: "none closed",
                  href: `/universities/${u.id}`,
                }))}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="list-heading" className="ui-card p-6">
          <h2 id="list-heading" className="text-xl font-bold">{seeAll ? "All universities" : "Your universities"}</h2>
          <p className="mt-1 text-sm text-muted">
            Final figures come from closed classrooms and use the grades saved at closing. In-progress figures come
            from open classrooms and use grades so far, so they move.
          </p>
          {lines.length === 0 ? (
            <p className="mt-4 text-sm text-muted">There are no universities yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">University</th>
                    <th scope="col">President</th>
                    <th scope="col" className="text-right">Colleges</th>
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
                  {lines.map((u) => (
                    <tr key={u.id}>
                      <th scope="row"><a className="ui-link" href={`/universities/${u.id}`}>{u.name}</a></th>
                      <td>{u.president?.name ?? <span className="text-muted">—</span>}</td>
                      <td className="text-right tabular-nums">{u.colleges.length}</td>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {seeAll && mayCreate && (
          <section aria-labelledby="manage-heading" className="ui-card p-6">
            <h2 id="manage-heading" className="text-xl font-bold">A new university</h2>
            <p className="mt-1 text-sm text-muted">
              {colleges === 0
                ? "There are no colleges yet. Set up colleges first, on the Colleges page; a university can be created now and given its colleges later."
                : unplaced === 0
                  ? "Every college is in a university."
                  : `${unplaced} ${unplaced === 1 ? "college has" : "colleges have"} no university, so ${unplaced === 1 ? "its" : "their"} results do not roll up to one yet.`}
            </p>
            <form action={createUniversity} className="mt-4 max-w-xl">
              <label className="block text-sm">
                <span className="ui-label">University name</span>
                <input name="name" required maxLength={80} className="ui-input mt-1" placeholder="Stilus University" />
              </label>
              {mayAssign && unplaced > 0 && (
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input type="checkbox" name="place" defaultChecked />
                  <span>
                    Place {unplaced === 1 ? "the college" : `all ${unplaced} colleges`} that {unplaced === 1 ? "has" : "have"} no university in it
                  </span>
                </label>
              )}
              <button className="ui-btn mt-4">Create university</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function UniversitiesPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Universities {...props} />
    </Suspense>
  );
}
