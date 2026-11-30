import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { onlyCourses } from "@/lib/access";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { reportViewer } from "./access";

const CRUMBS = [{ label: "StaxLib LMS", href: "/" }];
const HOME = [{ label: "⌂ Course Library", href: "/" }];

async function Reports() {
  const { courseIds } = await reportViewer();
  const courses = await prisma.course.findMany({
    where: onlyCourses(courseIds),
    orderBy: { title: "asc" },
    select: {
      slug: true,
      title: true,
      passMark: true,
      _count: { select: { enrollments: { where: { learner: { role: "LEARNER" } } } } },
    },
  });
  const withStudents = courses.filter((c) => c._count.enrollments > 0);
  const empty = courses.length - withStudents.length;

  return (
    <>
      <Banner
        crumbs={CRUMBS}
        title="Reports"
        subtitle="How students are doing in each course: progress, practice, exams and who may need attention."
        tabs={HOME}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        <section aria-labelledby="courses-heading" className="ui-card p-6">
          <h2 id="courses-heading" className="text-xl font-bold">Courses with students</h2>
          {withStudents.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No students are assigned to your courses yet. Assign a course to a Student on the accounts page and
              it will appear here.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Course</th>
                    <th scope="col" className="text-right">Students</th>
                    <th scope="col" className="text-right">Pass mark</th>
                  </tr>
                </thead>
                <tbody>
                  {withStudents.map((c) => (
                    <tr key={c.slug}>
                      <th scope="row">
                        <a className="ui-link" href={`/reports/courses/${c.slug}`}>{c.title}</a>
                      </th>
                      <td className="text-right tabular-nums">{c._count.enrollments}</td>
                      <td className="text-right tabular-nums">{c.passMark}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {empty > 0 && (
            <p className="mt-3 text-sm text-muted">
              {empty} more {empty === 1 ? "course has" : "courses have"} no students assigned.
            </p>
          )}
        </section>
      </main>
    </>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Reports />
    </Suspense>
  );
}
