import { MAX_CODE } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { MAX_WEEKS, dayText, durationLabel, scoreText, visibleClassrooms } from "@/lib/classrooms";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { assignableCourses } from "@/app/admin/manage";
import { createClassroom } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };
const CRUMBS = [{ label: "Campus", href: "/campus" }];
const HOME = [{ label: "⌂ Course Library", href: "/" }];

async function Classrooms({ searchParams }: Props) {
  const me = await requireLearner();
  if (!(await can(me, "classroom", "read"))) notFound();
  const { ok, error } = await searchParams;
  const mayCreate = await can(me, "classroom", "create");
  const [classrooms, courses] = await Promise.all([
    prisma.classroom.findMany({
      where: visibleClassrooms(me),
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        startDate: true,
        endDate: true,
        finalClassSize: true,
        classAverage: true,
        closedAt: true,
        course: { select: { title: true } },
        teacherId: true,
        teacher: { select: { name: true } },
        _count: { select: { students: true } },
      },
    }),
    mayCreate ? assignableCourses(me) : [],
  ]);
  const open = classrooms.filter((c) => c.status === "OPEN");
  const closed = classrooms.filter((c) => c.status === "CLOSED");
  const showTeacher = me.role === "ADMIN" || classrooms.some((c) => c.teacherId !== me.id);
  const today = dayText(new Date());

  return (
    <>
      <Banner
        crumbs={CRUMBS}
        title="Classrooms"
        subtitle="Run a course for a group of students: set its dates, register the students, and close it to save the final results."
        tabs={HOME}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-8 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {mayCreate && (
          <section aria-labelledby="new-heading" className="ui-card p-6">
            <h2 id="new-heading" className="text-xl font-bold">New classroom</h2>
            <p className="mt-1 text-sm text-muted">
              One classroom runs one course. Enter an end date, or leave it blank and give the duration in weeks.
            </p>
            {courses.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No courses are assigned to you, so you cannot open a classroom yet.</p>
            ) : (
              <form action={createClassroom} className="mt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="ui-label">Classroom name</span>
                    <input name="name" required maxLength={120} className="ui-input mt-1" placeholder="Astronomy, spring group" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Classroom ID <span className="font-normal normal-case text-muted">(optional)</span></span>
                    <input name="code" maxLength={MAX_CODE} className="ui-input mt-1 uppercase" placeholder="Leave blank for one such as ASTR-2701-01" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Course</span>
                    <select name="courseId" required defaultValue="" className="ui-input mt-1">
                      <option value="" disabled>Choose a course…</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="block text-sm">
                    <span className="ui-label">Start date</span>
                    <input name="startDate" type="date" required defaultValue={today} className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">End date</span>
                    <input name="endDate" type="date" className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Or duration in weeks</span>
                    <input name="weeks" type="number" min={1} max={MAX_WEEKS} className="ui-input mt-1" placeholder="12" />
                  </label>
                </div>
                <button className="ui-btn mt-4">Create classroom</button>
              </form>
            )}
          </section>
        )}

        <section aria-labelledby="open-heading" className="ui-card p-6">
          <h2 id="open-heading" className="text-xl font-bold">Open classrooms</h2>
          {open.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No classrooms are open.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Classroom</th>
                    <th scope="col">Course</th>
                    {showTeacher && <th scope="col">Teacher</th>}
                    <th scope="col">Start</th>
                    <th scope="col">End</th>
                    <th scope="col">Duration</th>
                    <th scope="col" className="text-right">Students</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap font-mono text-xs">{c.code ?? "—"}</td>
                      <th scope="row">
                        <a className="ui-link" href={`/classrooms/${c.id}`}>{c.name}</a>
                      </th>
                      <td>{c.course.title}</td>
                      {showTeacher && <td>{c.teacher.name}</td>}
                      <td>{dayText(c.startDate)}</td>
                      <td>
                        {dayText(c.endDate)}
                        {dayText(c.endDate) < today && <span className="ui-flag ml-2">Past end date</span>}
                      </td>
                      <td>{durationLabel(c.startDate, c.endDate)}</td>
                      <td className="text-right tabular-nums">{c._count.students}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {closed.length > 0 && (
          <section aria-labelledby="closed-heading" className="ui-card p-6">
            <h2 id="closed-heading" className="text-xl font-bold">Closed classrooms</h2>
            <p className="mt-1 text-sm text-muted">Results saved when each classroom was closed.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Classroom</th>
                    <th scope="col">Course</th>
                    {showTeacher && <th scope="col">Teacher</th>}
                    <th scope="col">Start</th>
                    <th scope="col">End</th>
                    <th scope="col">Closed</th>
                    <th scope="col" className="text-right">Final class size</th>
                    <th scope="col" className="text-right">End of class average</th>
                  </tr>
                </thead>
                <tbody>
                  {closed.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap font-mono text-xs">{c.code ?? "—"}</td>
                      <th scope="row">
                        <a className="ui-link" href={`/classrooms/${c.id}`}>{c.name}</a>
                      </th>
                      <td>{c.course.title}</td>
                      {showTeacher && <td>{c.teacher.name}</td>}
                      <td>{dayText(c.startDate)}</td>
                      <td>{dayText(c.endDate)}</td>
                      <td>{c.closedAt ? dayText(c.closedAt) : "—"}</td>
                      <td className="text-right tabular-nums">{c.finalClassSize ?? "—"}</td>
                      <td className="text-right tabular-nums">{scoreText(c.classAverage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </>
  );
}

export default function ClassroomsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Classrooms {...props} />
    </Suspense>
  );
}
