import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { can } from "@/lib/entitlements";
import { MAX_WEIGHT } from "@/lib/gradebook";
import { MAX_INSTRUCTIONS, MAX_TITLE, dueText, momentInput, momentText } from "@/lib/assignments";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import { createAssignment } from "./actions";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; lesson?: string }>;
};

const percent = (n: number | null) => (n === null ? "—" : `${Math.round(n)}%`);

// A classroom's assignments, and the form that sets a new one.
async function Assignments({ params, searchParams }: Props) {
  const { me, classroom, tabs, isOpen, mine } = await classroomView((await params).id);
  const { ok, error, lesson: fromLesson } = await searchParams;
  const mayEdit = isOpen && mine && (await can(me, "classroom", "update"));
  const [assignments, chapters] = await Promise.all([
    prisma.assignment.findMany({
      where: { classroomId: classroom.id },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        opensAt: true,
        dueAt: true,
        weight: true,
        lesson: { select: { title: true, module: { select: { position: true } } } },
        work: { select: { submittedAt: true, score: true } },
      },
    }),
    mayEdit
      ? prisma.module.findMany({
          where: { courseId: classroom.course.id },
          orderBy: { position: "asc" },
          select: { position: true, title: true, lessons: { orderBy: { position: "asc" }, select: { id: true, position: true, title: true } } },
        })
      : [],
  ]);
  const base = `/classrooms/${classroom.id}/assignments`;
  const now = new Date();
  const opens = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0);
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 23, 59);
  const toGrade = assignments.reduce((n, a) => n + a.work.filter((w) => w.submittedAt !== null && w.score === null).length, 0);

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Assignments"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${isOpen ? "open" : "closed"}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-labelledby="set-heading" className="ui-card p-6">
          <h2 id="set-heading" className="text-xl font-bold">Assignments set</h2>
          <p className="mt-1 text-sm text-muted">
            {assignments.length === 0
              ? "No assignments have been set in this classroom yet."
              : `${assignments.length} ${assignments.length === 1 ? "assignment" : "assignments"}; ${toGrade} handed in and waiting for a grade.`}
          </p>
          {assignments.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Assignment</th>
                    <th scope="col">Opens</th>
                    <th scope="col">Due</th>
                    <th scope="col" className="text-right">Assigned</th>
                    <th scope="col" className="text-right">Handed in</th>
                    <th scope="col" className="text-right">Graded</th>
                    <th scope="col" className="text-right">Average</th>
                    <th scope="col" className="text-right">Weight</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((a) => {
                    const handedIn = a.work.filter((w) => w.submittedAt !== null).length;
                    const scores = a.work.map((w) => w.score).filter((s): s is number => s !== null);
                    const waiting = a.work.filter((w) => w.submittedAt !== null && w.score === null).length;
                    return (
                      <tr key={a.id}>
                        <th scope="row">
                          <a className="ui-link" href={`${base}/${a.id}`}>{a.title}</a>
                          <span className="block text-xs font-normal text-muted">
                            Chapter {a.lesson.module.position} · {a.lesson.title}
                          </span>
                        </th>
                        <td className="whitespace-nowrap">{momentText(a.opensAt)}</td>
                        <td className="whitespace-nowrap">
                          {momentText(a.dueAt)}
                          {isOpen && <span className="block text-xs text-muted">{dueText(a.dueAt, now)}</span>}
                        </td>
                        <td className="text-right tabular-nums">{a.work.length}</td>
                        <td className="text-right tabular-nums">{handedIn}</td>
                        <td className="text-right tabular-nums">
                          {scores.length}
                          {waiting > 0 && <span className="ui-flag ml-2">{waiting} to grade</span>}
                        </td>
                        <td className="text-right tabular-nums">
                          {percent(scores.length > 0 ? scores.reduce((x, y) => x + y, 0) / scores.length : null)}
                        </td>
                        <td className="text-right tabular-nums">{a.weight > 0 ? a.weight : "not counted"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            Times are in the server&rsquo;s time zone. Work handed in after the due time is accepted and marked late.
            A graded assignment counts in the Gradebook by its weight, alongside the exams.
          </p>
        </section>

        {mayEdit && (
          <section id="new" aria-labelledby="new-heading" className="ui-card p-6">
            <h2 id="new-heading" className="text-xl font-bold">Set an assignment</h2>
            <p className="mt-1 text-sm text-muted">
              Choose the lesson it comes from, write what the student should do, and tick who it is for. Students
              type their answer on the site and you grade it as a percent, or with a rubric.
            </p>
            {classroom.students.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Register students on the Roster page first.</p>
            ) : (
              <form action={createAssignment} className="mt-4 space-y-4">
                <input type="hidden" name="classroomId" value={classroom.id} />
                <div className="grid gap-3 lg:grid-cols-2">
                  <label className="block text-sm">
                    <span className="ui-label">Lesson</span>
                    <select name="lessonId" required defaultValue={fromLesson ?? ""} className="ui-input mt-1">
                      <option value="" disabled>Choose a lesson</option>
                      {chapters.map((c) => (
                        <optgroup key={c.position} label={`Chapter ${c.position}: ${c.title}`}>
                          {c.lessons.map((l) => (
                            <option key={l.id} value={l.id}>{c.position}.{l.position} {l.title}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Title</span>
                    <input name="title" required maxLength={MAX_TITLE} className="ui-input mt-1" />
                  </label>
                </div>
                <label className="block text-sm">
                  <span className="ui-label">What the student should do</span>
                  <textarea name="instructions" required rows={6} maxLength={MAX_INSTRUCTIONS} className="ui-input mt-1" />
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-sm">
                    <span className="ui-label">Opens</span>
                    <input name="opensAt" type="datetime-local" required defaultValue={momentInput(opens)} className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Due</span>
                    <input name="dueAt" type="datetime-local" required defaultValue={momentInput(due)} className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Weight in the grade</span>
                    <input name="weight" type="number" min={0} max={MAX_WEIGHT} step="any" required defaultValue={1} className="ui-input mt-1" />
                  </label>
                </div>
                <fieldset>
                  <legend className="ui-label">Assign to ({classroom.students.length} in this classroom; untick anyone it is not for)</legend>
                  <div className="ui-checks mt-2">
                    {classroom.students.map((s) => (
                      <label key={s.learnerId}>
                        <input type="checkbox" name="student" value={s.learnerId} defaultChecked />
                        <span>
                          {s.learner.name}
                          <span className="block text-xs text-muted">{s.learner.email}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="rubric" className="mt-1" />
                  <span>
                    Grade with a rubric
                    <span className="block text-xs text-muted">
                      After you set it, you are taken to the assignment&rsquo;s rubric to add its criteria. You can also add a rubric later.
                    </span>
                  </span>
                </label>
                <button className="ui-btn">Set assignment</button>
              </form>
            )}
          </section>
        )}
      </main>
    </>
  );
}

export default function AssignmentsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Assignments {...props} />
    </Suspense>
  );
}
