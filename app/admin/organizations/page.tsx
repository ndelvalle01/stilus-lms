import { Suspense } from "react";
import { notFound } from "next/navigation";
import { system } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { isPlatformAdmin } from "@/lib/org";
import { ADMINISTRATION } from "@/lib/menus";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { setCourseNonCommercial, setNonCommercialUse } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };

// The organizations on this site and the licence switch of each course. Only
// the platform's Admin opens it, which is why it may read across organizations.
async function Organizations({ searchParams }: Props) {
  const me = await requireLearner();
  if (!isPlatformAdmin(me)) notFound();
  const { ok, error } = await searchParams;
  const [organizations, courses] = await Promise.all([
    system.organization.findMany({
      orderBy: [{ isHome: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isHome: true, nonCommercialUse: true, createdAt: true, _count: { select: { learners: true, classrooms: true } } },
    }),
    system.course.findMany({
      orderBy: [{ nonCommercial: "desc" }, { title: "asc" }],
      select: { id: true, title: true, license: true, publisher: true, nonCommercial: true },
    }),
  ]);
  const marked = courses.filter((c) => c.nonCommercial).length;

  return (
    <>
      <Banner
        crumbs={[{ label: ADMINISTRATION.label, href: ADMINISTRATION.href }]}
        title="Organizations and licences"
        subtitle="Which organizations may use books whose licence forbids commercial use."
        tabs={[{ label: "← Administration", href: ADMINISTRATION.href }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-8 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-labelledby="org-heading" className="ui-card p-6">
          <h2 id="org-heading" className="text-xl font-bold">Organizations</h2>
          <p className="mt-1 text-sm text-muted">
            An organization that is switched off does not see non-commercial courses anywhere: not in the Course
            Library, in search, or when assigning courses. Its own classrooms, grades and notes for those courses
            are hidden too; they are kept, and return if it is switched on again. Switch an organization on only
            where its use of those books is not commercial, or the publisher has given permission.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="ui-table w-full text-sm">
              <thead>
                <tr>
                  <th scope="col">Organization</th>
                  <th scope="col">People</th>
                  <th scope="col">Classrooms</th>
                  <th scope="col">Non-commercial courses</th>
                  <th scope="col"><span className="sr-only">Change</span></th>
                </tr>
              </thead>
              <tbody>
                {organizations.map((o) => (
                  <tr key={o.id}>
                    <th scope="row">
                      {o.name}
                      {o.isHome && <span className="ml-2 text-xs font-normal text-muted">runs this site</span>}
                    </th>
                    <td>{o._count.learners}</td>
                    <td>{o._count.classrooms}</td>
                    <td>{o.nonCommercialUse ? "May use them" : "Hidden"}</td>
                    <td>
                      <form action={setNonCommercialUse}>
                        <input type="hidden" name="organizationId" value={o.id} />
                        <input type="hidden" name="allow" value={o.nonCommercialUse ? "no" : "yes"} />
                        <button className="ui-tool">{o.nonCommercialUse ? "Hide them" : "Allow them"}</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="course-heading" className="ui-card p-6">
          <h2 id="course-heading" className="text-xl font-bold">Courses</h2>
          <p className="mt-1 text-sm text-muted">
            {marked} of {courses.length} courses are marked non-commercial. A course is marked from its licence when
            it is first imported. Clear a mark only when the publisher has given written permission for commercial
            use; the licence shown on the course&rsquo;s pages does not change.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="ui-table w-full text-sm">
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Publisher</th>
                  <th scope="col">Licence</th>
                  <th scope="col">Commercial use</th>
                  <th scope="col"><span className="sr-only">Change</span></th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">{c.title}</th>
                    <td>{c.publisher}</td>
                    <td>{c.license}</td>
                    <td>{c.nonCommercial ? "Not allowed" : "Allowed"}</td>
                    <td>
                      <form action={setCourseNonCommercial}>
                        <input type="hidden" name="courseId" value={c.id} />
                        <input type="hidden" name="mark" value={c.nonCommercial ? "no" : "yes"} />
                        <button className="ui-tool">{c.nonCommercial ? "Mark as cleared" : "Mark non-commercial"}</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}

export default function OrganizationsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Organizations {...props} />
    </Suspense>
  );
}
