import { MAX_CODE } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { can } from "@/lib/entitlements";
import { MAX_WEEKS, classAverage, dayText, durationLabel, registrable, scoreText } from "@/lib/classrooms";
import { gradebook } from "@/lib/gradebook";
import { classroomView } from "@/app/classrooms/view";
import { prisma } from "@/lib/db";
import { placeCourse } from "@/app/departments/actions";
import ImportRoster from "./ImportRoster";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import {
  closeClassroom,
  createStudent,
  deleteClassroom,
  registerStudents,
  removeStudent,
  reopenClassroom,
  updateClassroom,
} from "@/app/classrooms/actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

async function Classroom({ params, searchParams }: Props) {
  const { me, classroom, tabs, isOpen, mine } = await classroomView((await params).id);

  const { ok, error } = await searchParams;
  // Whoever may move courses between departments can also do it from a classroom.
  const departments = (await can(me, "department", "assign")) ? await prisma.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : null;
  const dept = classroom.course.department;
  const placement = dept ? [dept.college?.university?.name, dept.college?.name, dept.name].filter(Boolean).join(" › ") : "";
  const [mayEdit, mayAssign, mayDelete, mayAddAccounts, seeReports] = await Promise.all([
    mine && can(me, "classroom", "update"),
    mine && can(me, "classroom", "assign"),
    mine && can(me, "classroom", "delete"),
    can(me, "user", "create"),
    can(me, "report", "read"),
  ]);

  // Open: grades as they stand today. Closed: the grades saved at closing.
  const book = isOpen ? await gradebook(classroom, classroom.students.map((s) => s.learner)) : null;
  const roster = classroom.students.map((s) => {
    const now = book?.rows.find((r) => r.learnerId === s.learnerId);
    return {
      learnerId: s.learnerId,
      name: s.learner.name,
      email: s.learner.email,
      registered: s.registeredAt,
      average: book ? (now?.grade ?? null) : s.finalAverage,
      examsTaken: book ? (now?.examsTaken ?? 0) : (s.finalExamsTaken ?? 0),
      examsPassed: book ? (now?.examsPassed ?? 0) : (s.finalExamsPassed ?? 0),
    };
  });
  const size = isOpen ? roster.length : (classroom.finalClassSize ?? roster.length);
  const average = isOpen ? classAverage(roster.map((r) => r.average)) : classroom.classAverage;
  const scored = roster.filter((r) => r.average !== null).length;
  const candidates = isOpen && mayAssign ? await registrable(me, classroom) : [];
  const pastEnd = isOpen && dayText(classroom.endDate) < dayText(new Date());

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }]}
        title={classroom.name}
        subtitle={`${classroom.code ? `ID ${classroom.code} · ` : ""}${classroom.course.title}${classroom.course.department ? ` · ${classroom.course.department.name}` : ""} · taught by ${classroom.teacher.name} · ${isOpen ? "open" : "closed"}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-labelledby="summary-heading" className="ui-card p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="summary-heading" className="text-xl font-bold">{isOpen ? "Classroom so far" : "Final results"}</h2>
            <span className={`ui-status ui-status-${isOpen ? "open" : "closed"}`}>{isOpen ? "Open" : "Closed"}</span>
            {pastEnd && <span className="ui-flag">Past end date: ready to close</span>}
          </div>
          <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <dt className="ui-label">Start date</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums">{dayText(classroom.startDate)}</dd>
            </div>
            <div>
              <dt className="ui-label">End date</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums">{dayText(classroom.endDate)}</dd>
            </div>
            <div>
              <dt className="ui-label">Duration</dt>
              <dd className="mt-1 text-lg font-bold">{durationLabel(classroom.startDate, classroom.endDate)}</dd>
            </div>
            <div>
              <dt className="ui-label">{isOpen ? "Class size" : "Final class size"}</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums">{size}</dd>
            </div>
            <div>
              <dt className="ui-label">{isOpen ? "Class average so far" : "End of class average"}</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums">{scoreText(average)}</dd>
            </div>
            <div>
              <dt className="ui-label">Pass mark</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums">{classroom.course.passMark}%</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-muted">
            {isOpen
              ? "These figures move as students take exams. Closing the classroom saves them."
              : `Saved when the classroom was closed${classroom.closedAt ? ` on ${dayText(classroom.closedAt)}` : ""}${
                  classroom.closedBy ? ` by ${classroom.closedBy.name}` : ""
                }. They no longer change.`}{" "}
            The class average is the mean of the students&rsquo; grades
            {isOpen
              ? `; ${scored} of ${roster.length} ${roster.length === 1 ? "student has" : "students have"} one so far. Students with no exam attempts are left out until the classroom is closed, when an exam not taken counts as zero.`
              : ". An exam a student did not take counts as zero in their final grade."}
          </p>
        </section>

        <section aria-labelledby="roster-heading" className="ui-card p-6">
          <h2 id="roster-heading" className="text-xl font-bold">Students</h2>
          {roster.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No students are registered yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Registered</th>
                    <th scope="col" className="text-right">Exams taken</th>
                    <th scope="col" className="text-right">Exams passed</th>
                    <th scope="col" className="text-right">{isOpen ? "Course average so far" : "End of course average"}</th>
                    {isOpen && mayAssign && <th scope="col"><span className="sr-only">Remove</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {roster.map((r) => (
                    <tr key={r.learnerId}>
                      <th scope="row">
                        {seeReports ? (
                          <a className="ui-link" href={`/reports/students/${r.learnerId}`}>{r.name}</a>
                        ) : (
                          r.name
                        )}
                        <span className="block text-xs font-normal text-muted">{r.email}</span>
                      </th>
                      <td>{dayText(r.registered)}</td>
                      <td className="text-right tabular-nums">{r.examsTaken}</td>
                      <td className="text-right tabular-nums">{r.examsPassed}</td>
                      <td className="text-right tabular-nums">{scoreText(r.average)}</td>
                      {isOpen && mayAssign && (
                        <td className="text-right">
                          <form action={removeStudent}>
                            <input type="hidden" name="classroomId" value={classroom.id} />
                            <input type="hidden" name="learnerId" value={r.learnerId} />
                            <button className="ui-tool" aria-label={`Remove ${r.name} from this classroom`}>Remove</button>
                          </form>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            A student&rsquo;s course average is their grade in the gradebook: their recency-weighted score on each
            exam, counted by the weight the exam has in this classroom. Exams count equally until weights are set
            on the Gradebook page.
          </p>
        </section>

        {isOpen && mayAssign && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="register-heading" className="ui-card p-6">
              <h2 id="register-heading" className="text-xl font-bold">Register students</h2>
              <p className="mt-1 text-sm text-muted">
                Registering a student also assigns them {classroom.course.title} if they do not have it yet.
              </p>
              {candidates.length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  {me.role === "ADMIN"
                    ? "Every Student account is already in this classroom."
                    : "No more Students to register: the list shows Students you created and Students who already have this course."}
                </p>
              ) : (
                <form action={registerStudents} className="mt-4">
                  <input type="hidden" name="classroomId" value={classroom.id} />
                  <div className="ui-checks">
                    {candidates.map((s) => (
                      <label key={s.id}>
                        <input type="checkbox" name="student" value={s.id} />
                        <span>
                          {s.name}
                          <span className="block text-xs text-muted">{s.email}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <button className="ui-btn mt-4">Register ticked students</button>
                </form>
              )}
            </section>

            {mayAddAccounts && (
              <section aria-labelledby="new-student-heading" className="ui-card p-6">
                <h2 id="new-student-heading" className="text-xl font-bold">New student</h2>
                <p className="mt-1 text-sm text-muted">
                  Creates a Student account and registers it here in one step. The site sends no email, so pass
                  the sign-in details on yourself.
                </p>
                <form action={createStudent} className="mt-4 space-y-3">
                  <input type="hidden" name="classroomId" value={classroom.id} />
                  <label className="block text-sm">
                    <span className="ui-label">Name</span>
                    <input name="name" required maxLength={120} className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Email</span>
                    <input name="email" type="email" required maxLength={200} className="ui-input mt-1" autoComplete="off" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Starting password</span>
                    <input name="password" type="text" required minLength={8} className="ui-input mt-1" autoComplete="off" />
                  </label>
                  <button className="ui-btn">Create and register</button>
                </form>
              </section>
            )}
          </div>
        )}

        {isOpen && mayAssign && <ImportRoster classroomId={classroom.id} mayCreate={mayAddAccounts} />}

        {departments && (
          <section id="place" aria-labelledby="place-heading" className="ui-card scroll-mt-6 p-6">
            <h2 id="place-heading" className="text-xl font-bold">Department</h2>
            <p className="mt-1 text-sm text-muted">
              A classroom has no department of its own: it follows its course. Choosing a department here places{" "}
              <strong>{classroom.course.title}</strong> in it, and every classroom of that course moves with it.
              {placement && <> At present: {placement}.</>}
            </p>
            {departments.length === 0 ? (
              <p className="mt-3 text-sm">
                There are no departments yet. <a className="ui-link" href="/departments">Create one on the Departments page</a>, then choose it here.
              </p>
            ) : (
              <form action={placeCourse} className="mt-4 flex flex-wrap items-end gap-3">
                <input type="hidden" name="classroomId" value={classroom.id} />
                <label className="block text-sm">
                  <span className="ui-label">Department of {classroom.course.title}</span>
                  <select name="departmentId" defaultValue={classroom.course.department?.id ?? ""} className="ui-input mt-1">
                    <option value="">No department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>
                <button className="ui-btn-ghost">Save department</button>
              </form>
            )}
          </section>
        )}

        {isOpen && mayEdit && (
          <section aria-labelledby="details-heading" className="ui-card p-6">
            <h2 id="details-heading" className="text-xl font-bold">Name, ID and dates</h2>
            <form action={updateClassroom} className="mt-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label className="block text-sm">
                  <span className="ui-label">Classroom name</span>
                  <input name="name" required maxLength={120} defaultValue={classroom.name} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Classroom ID</span>
                  <input name="code" maxLength={MAX_CODE} defaultValue={classroom.code ?? ""} className="ui-input mt-1 uppercase" placeholder="Given on saving" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Start date</span>
                  <input name="startDate" type="date" required defaultValue={dayText(classroom.startDate)} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">End date</span>
                  <input name="endDate" type="date" defaultValue={dayText(classroom.endDate)} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Or duration in weeks</span>
                  <input name="weeks" type="number" min={1} max={MAX_WEEKS} className="ui-input mt-1" placeholder="Clear the end date to use this" />
                </label>
              </div>
              <button className="ui-btn-ghost mt-4">Save details</button>
            </form>
          </section>
        )}

        {isOpen && mayEdit && (
          <section aria-labelledby="close-heading" className="ui-card p-6">
            <h2 id="close-heading" className="text-xl font-bold">Close the classroom</h2>
            <p className="mt-1 text-sm text-muted">
              Closing saves the final class size, each student&rsquo;s end of course average and the end of class
              average. After that the students keep the lessons and their past attempts, but can no longer start an
              exam in {classroom.course.title} unless they are also in another open classroom for it. Only the Admin
              can reopen a closed classroom.
            </p>
            <form action={closeClassroom} className="mt-4 flex flex-wrap items-center gap-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" required />
                <span>I want to close this classroom and save its results.</span>
              </label>
              <button className="ui-btn">Close classroom</button>
            </form>
          </section>
        )}

        {!isOpen && me.role === "ADMIN" && (
          <section aria-labelledby="reopen-heading" className="ui-card p-6">
            <h2 id="reopen-heading" className="text-xl font-bold">Reopen the classroom</h2>
            <p className="mt-1 text-sm text-muted">
              Reopening discards the saved results and lets the students take exams again. The results are worked
              out afresh the next time the classroom is closed.
            </p>
            <form action={reopenClassroom} className="mt-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <button className="ui-btn-ghost">Reopen classroom</button>
            </form>
          </section>
        )}

        {isOpen && mayDelete && (
          <section aria-labelledby="delete-heading" className="ui-card p-6">
            <h2 id="delete-heading" className="text-xl font-bold">Delete the classroom</h2>
            <p className="mt-1 text-sm text-muted">
              For a classroom made by mistake. Its roster is removed, and so is course access that students got only
              by being registered here. Exam attempts are kept. A closed classroom cannot be deleted.
            </p>
            <form action={deleteClassroom} className="mt-4 flex flex-wrap items-center gap-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" required />
                <span>I want to delete this classroom.</span>
              </label>
              <button className="ui-btn-ghost">Delete classroom</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function ClassroomPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Classroom {...props} />
    </Suspense>
  );
}
