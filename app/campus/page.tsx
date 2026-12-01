import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { CAMPUS, campusCounts, campusLinks } from "@/lib/campus";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The parent page of Universities, Colleges, Departments and Classrooms. It
// shows only the pages this person may open, with how many of each they can see.
async function Campus() {
  const me = await requireLearner();
  const links = await campusLinks(me);
  if (links.length === 0) notFound();
  const n = await campusCounts(me, links);
  const count = {
    universities: plural(n.universities, "university", "universities"),
    colleges: plural(n.colleges, "college", "colleges"),
    departments: plural(n.departments, "department", "departments"),
    classrooms: `${plural(n.classrooms, "classroom", "classrooms")}, ${n.openClassrooms} open`,
  };

  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title={CAMPUS.label}
        subtitle="How teaching is organised, from universities down to classrooms. Results roll up from each student through every level."
        tabs={[{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        <ul className="grid gap-5 sm:grid-cols-2">
          {links.map((link) => (
            <li key={link.id}>
              <a href={link.href} className="ui-card ui-campus-card block h-full p-6">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-xl font-bold">{link.label}</span>
                  <span className="text-sm tabular-nums text-muted">{count[link.id]}</span>
                </span>
                <span className="mt-2 block text-sm text-muted">{link.note}</span>
                <span className="ui-link mt-4 inline-block text-sm font-semibold">Open {link.label.toLowerCase()} →</span>
              </a>
            </li>
          ))}
        </ul>

        <section aria-labelledby="ladder-heading" className="ui-card p-6">
          <h2 id="ladder-heading" className="text-lg font-bold">How the levels fit together</h2>
          <ol className="ui-ladder mt-4" aria-label="From the largest unit to the smallest">
            {["University", "College", "Department", "Course", "Classroom", "Student"].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted">
            Each level holds the one after it. A student&rsquo;s grade is worked out in the classroom, and every level
            above shows the average of the students beneath it, each student counting once.
          </p>
        </section>
      </main>
    </>
  );
}

export default function CampusPage() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Campus />
    </Suspense>
  );
}
