import { partWords } from "@/lib/parts";
import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { courseIdsFor } from "@/lib/access";
import { dueText, momentText, workLabel, workState } from "@/lib/assignments";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";

// A student's own assignments, across every classroom they sit in.
async function MyAssignments() {
  const me = await requireLearner();
  const courseIds = await courseIdsFor(me);
  const rows = await prisma.assignmentWork.findMany({
    where: {
      learnerId: me.id,
      assignment: {
        classroom: {
          students: { some: { learnerId: me.id } },
          ...(courseIds === null ? {} : { courseId: { in: courseIds } }),
        },
      },
    },
    orderBy: { assignment: { dueAt: "asc" } },
    select: {
      submittedAt: true,
      score: true,
      assignment: {
        select: {
          id: true,
          title: true,
          opensAt: true,
          dueAt: true,
          lesson: { select: { title: true, module: { select: { position: true } } } },
          classroom: { select: { code: true, name: true, status: true, course: { select: { title: true, slug: true } } } },
        },
      },
    },
  });
  const now = new Date();
  const todo = rows.filter((r) => r.submittedAt === null && r.score === null && r.assignment.classroom.status === "OPEN");
  const done = rows.filter((r) => !todo.includes(r));

  const table = (list: typeof rows, caption: string) => (
    <div className="mt-4 overflow-x-auto">
      <table className="ui-table ui-matrix w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Assignment</th>
            <th scope="col">Classroom</th>
            <th scope="col">Due</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {list.map(({ assignment: a, ...w }) => {
            const open = now.getTime() >= a.opensAt.getTime();
            return (
              <tr key={a.id}>
                <th scope="row">
                  {open ? <a className="ui-link" href={`/assignments/${a.id}`}>{a.title}</a> : a.title}
                  <span className="block text-xs font-normal text-muted">
                    {partWords(a.classroom.course.slug).One} {a.lesson.module.position} · {a.lesson.title}
                  </span>
                </th>
                <td>
                  {withId(a.classroom)}
                  <span className="block text-xs text-muted">{a.classroom.course.title}</span>
                </td>
                <td className="whitespace-nowrap">
                  {momentText(a.dueAt)}
                  {w.submittedAt === null && a.classroom.status === "OPEN" && (
                    <span className="block text-xs text-muted">{open ? dueText(a.dueAt, now) : `opens ${momentText(a.opensAt)}`}</span>
                  )}
                </td>
                <td>
                  <span className={`ui-status ui-work-${workState(a, w, now)}`}>{workLabel(a, w, now)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title="My assignments"
        subtitle="Written work your teachers have set for you, with when each is due and your grade once it is marked."
        tabs={[{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        <section aria-labelledby="todo-heading" className="ui-card p-6">
          <h2 id="todo-heading" className="text-xl font-bold">To do</h2>
          {todo.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              {rows.length === 0 ? "You have not been set any assignments." : "Nothing waiting. Everything set for you has been handed in."}
            </p>
          ) : (
            table(todo, "Assignments still to hand in")
          )}
        </section>
        {done.length > 0 && (
          <section aria-labelledby="done-heading" className="ui-card p-6">
            <h2 id="done-heading" className="text-xl font-bold">Handed in and graded</h2>
            {table(done, "Assignments handed in, graded or closed")}
          </section>
        )}
        <p className="text-xs text-muted">Times are in the server&rsquo;s time zone.</p>
      </main>
    </>
  );
}

export default function MyAssignmentsPage() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <MyAssignments />
    </Suspense>
  );
}
