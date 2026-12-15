import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { can } from "@/lib/entitlements";
import { MAX_WEIGHT } from "@/lib/gradebook";
import { MAX_FEEDBACK, MAX_INSTRUCTIONS, MAX_TITLE, dueText, isLate, momentInput, momentText, workLabel, workState } from "@/lib/assignments";
import Banner from "@/app/Banner";
import RichText from "@/app/RichText";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import RubricView from "@/app/assignments/RubricView";
import { MAX_COMMENT, rubricLocked } from "@/lib/rubrics";
import RubricEditor from "./RubricEditor";
import { deleteAssignment, gradeWork, returnWork, updateAssignment } from "../actions";

type Props = {
  params: Promise<{ id: string; aid: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

// One assignment as its teacher sees it: the task, who has handed in, and the grading.
async function Assignment({ params, searchParams }: Props) {
  const { id, aid } = await params;
  const { me, classroom, tabs, isOpen, mine } = await classroomView(id);
  const assignmentId = Number(aid);
  const assignment = Number.isInteger(assignmentId)
    ? await prisma.assignment.findFirst({
        where: { id: assignmentId, classroomId: classroom.id },
        include: {
          lesson: { select: { id: true, title: true, position: true, module: { select: { position: true, title: true, courseId: true } } } },
          work: {
            include: {
              learner: { select: { id: true, name: true, email: true } },
              gradedBy: { select: { name: true } },
              rubricScores: { select: { criterionId: true, levelId: true, comment: true } },
            },
          },
          rubric: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              levels: { orderBy: { position: "asc" }, select: { id: true, label: true, description: true, points: true } },
            },
          },
        },
      })
    : null;
  if (!assignment) notFound();
  const { ok, error } = await searchParams;
  const mayEdit = isOpen && mine && (await can(me, "classroom", "update"));
  const mayDelete = isOpen && mine && (await can(me, "classroom", "delete"));
  const chapters = mayEdit
    ? await prisma.module.findMany({
        where: { courseId: classroom.course.id },
        orderBy: { position: "asc" },
        select: { position: true, title: true, lessons: { orderBy: { position: "asc" }, select: { id: true, position: true, title: true } } },
      })
    : [];
  const base = `/classrooms/${classroom.id}/assignments`;
  const now = new Date();
  const work = [...assignment.work].sort((a, b) => a.learner.name.localeCompare(b.learner.name));
  const assigned = new Set(work.map((w) => w.learnerId));
  const handedIn = work.filter((w) => w.submittedAt !== null).length;
  const scores = work.map((w) => w.score).filter((s): s is number => s !== null);
  const waiting = work.filter((w) => w.submittedAt !== null && w.score === null).length;
  const lesson = assignment.lesson;
  const rubric = assignment.rubric;
  const locked = rubric.length > 0 && (await rubricLocked(assignment.id));

  return (
    <>
      <Banner
        crumbs={[
          { label: "Classrooms", href: "/classrooms" },
          { label: classroom.name, href: `/classrooms/${classroom.id}` },
          { label: "Assignments", href: base },
        ]}
        title={assignment.title}
        subtitle={`Chapter ${lesson.module.position} · ${lesson.title} · opens ${momentText(assignment.opensAt)} · due ${momentText(assignment.dueAt)}`}
        tabs={[{ label: "← All assignments", href: base }, { label: "Open the lesson", href: `/lessons/${lesson.id}` }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Assigned to</dt><dd>{work.length}</dd></div>
            <div><dt>Handed in</dt><dd>{handedIn}</dd></div>
            <div><dt>Waiting for a grade</dt><dd>{waiting}</dd></div>
            <div><dt>Average grade</dt><dd>{scores.length > 0 ? `${Math.round(scores.reduce((x, y) => x + y, 0) / scores.length)}%` : "—"}</dd></div>
            <div><dt>Weight</dt><dd>{assignment.weight > 0 ? assignment.weight : "Not counted"}</dd></div>
          </dl>
          <h2 className="mt-6 font-semibold">What the student is asked to do</h2>
          <div className="ui-prose-block mt-2"><RichText text={assignment.instructions} /></div>
          <p className="mt-3 text-xs text-muted">
            {isOpen ? `It is ${dueText(assignment.dueAt, now)}. ` : ""}Times are in the server&rsquo;s time zone.
          </p>
        </section>

        {(rubric.length > 0 || mayEdit) && (
          <RubricEditor classroomId={classroom.id} assignmentId={assignment.id} criteria={rubric} mayEdit={mayEdit} locked={locked} />
        )}

        <section aria-labelledby="work-heading" className="space-y-4">
          <h2 id="work-heading" className="text-xl font-bold">Students&rsquo; work</h2>
          {work.map((w) => {
            const state = workState(assignment, w, now);
            return (
              <article key={w.learnerId} id={`work-${w.learnerId}`} className="ui-card p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="font-semibold">
                    {w.learner.name}
                    <span className="ml-2 text-xs font-normal text-muted">{w.learner.email}</span>
                  </h3>
                  <span className={`ui-status ui-work-${state}`}>{workLabel(assignment, w, now)}</span>
                </div>
                {w.submittedAt === null ? (
                  <p className="mt-3 text-sm text-muted">Nothing handed in yet.</p>
                ) : (
                  <>
                    <p className="mt-2 text-xs text-muted">
                      Handed in {momentText(w.submittedAt)}
                      {isLate(assignment, w) ? ", after the due time" : ""}
                    </p>
                    <div className="ui-answer mt-2">{w.answer}</div>
                  </>
                )}
                {w.score !== null && (
                  <p className="mt-3 text-sm">
                    <strong>Grade {w.score}%</strong>
                    {w.gradedAt ? ` · graded ${momentText(w.gradedAt)}` : ""}
                    {w.gradedBy ? ` by ${w.gradedBy.name}` : ""}
                  </p>
                )}
                {!mayEdit && w.score !== null && rubric.length > 0 && w.rubricScores.length > 0 && (
                  <div className="mt-3">
                    <RubricView criteria={rubric} picks={w.rubricScores} />
                  </div>
                )}
                {mayEdit ? (
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <form action={gradeWork} className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
                      <input type="hidden" name="classroomId" value={classroom.id} />
                      <input type="hidden" name="assignmentId" value={assignment.id} />
                      <input type="hidden" name="learnerId" value={w.learnerId} />
                      {rubric.length > 0 ? (
                        <div className="w-full space-y-3">
                          {rubric.map((c) => {
                            const pick = w.rubricScores.find((p) => p.criterionId === c.id);
                            return (
                              <fieldset key={c.id} className="rounded border border-line p-3">
                                <legend className="px-1 text-sm font-semibold">{c.title}</legend>
                                {c.description && <p className="text-xs text-muted">{c.description}</p>}
                                <div className="mt-2 grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
                                  {c.levels.map((l) => (
                                    <label
                                      key={l.id}
                                      className="ui-choice flex cursor-pointer flex-col px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
                                    >
                                      <span className="flex items-center gap-2">
                                        <input type="radio" name={`level-${c.id}`} value={l.id} required defaultChecked={pick?.levelId === l.id} />
                                        <span className="font-semibold">{l.label}</span>
                                        <span className="text-xs text-muted">{l.points} pt</span>
                                      </span>
                                      {l.description && <span className="mt-1 text-xs text-muted">{l.description}</span>}
                                    </label>
                                  ))}
                                </div>
                                <input
                                  name={`comment-${c.id}`}
                                  maxLength={MAX_COMMENT}
                                  defaultValue={pick?.comment ?? ""}
                                  placeholder="Comment on this criterion (optional)"
                                  aria-label={`Comment on ${c.title} for ${w.learner.name}`}
                                  className="ui-input mt-2 text-sm"
                                />
                              </fieldset>
                            );
                          })}
                          <p className="text-xs text-muted">The grade is worked out from the levels you pick.</p>
                        </div>
                      ) : (
                      <label className="block text-sm">
                        <span className="ui-label">Grade (%)</span>
                        <input
                          name="score"
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          required
                          defaultValue={w.score ?? ""}
                          className="ui-input mt-1 w-28"
                          aria-label={`Grade for ${w.learner.name}, percent`}
                        />
                      </label>
                      )}
                      <label className="block min-w-0 flex-1 text-sm">
                        <span className="ui-label">Feedback for the student</span>
                        <textarea
                          name="feedback"
                          rows={2}
                          maxLength={MAX_FEEDBACK}
                          defaultValue={w.feedback ?? ""}
                          className="ui-input mt-1"
                          aria-label={`Feedback for ${w.learner.name}`}
                        />
                      </label>
                      <button className="ui-btn">{w.score === null ? "Save grade" : "Change grade"}</button>
                    </form>
                    {w.score !== null && (
                      <form action={returnWork}>
                        <input type="hidden" name="classroomId" value={classroom.id} />
                        <input type="hidden" name="assignmentId" value={assignment.id} />
                        <input type="hidden" name="learnerId" value={w.learnerId} />
                        <button className="ui-btn-ghost" title="Takes the grade back so the student can change their answer and hand it in again">
                          Return to student
                        </button>
                      </form>
                    )}
                  </div>
                ) : (
                  w.feedback && <p className="mt-2 text-sm text-muted">Feedback: {w.feedback}</p>
                )}
              </article>
            );
          })}
        </section>

        {mayEdit && (
          <section aria-labelledby="edit-heading" className="ui-card p-6">
            <details>
              <summary id="edit-heading" className="cursor-pointer text-xl font-bold">Change this assignment</summary>
              <form action={updateAssignment} className="mt-4 space-y-4">
                <input type="hidden" name="classroomId" value={classroom.id} />
                <input type="hidden" name="assignmentId" value={assignment.id} />
                <div className="grid gap-3 lg:grid-cols-2">
                  <label className="block text-sm">
                    <span className="ui-label">Lesson</span>
                    <select name="lessonId" required defaultValue={lesson.id} className="ui-input mt-1">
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
                    <input name="title" required maxLength={MAX_TITLE} defaultValue={assignment.title} className="ui-input mt-1" />
                  </label>
                </div>
                <label className="block text-sm">
                  <span className="ui-label">What the student should do</span>
                  <textarea name="instructions" required rows={6} maxLength={MAX_INSTRUCTIONS} defaultValue={assignment.instructions} className="ui-input mt-1" />
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-sm">
                    <span className="ui-label">Opens</span>
                    <input name="opensAt" type="datetime-local" required defaultValue={momentInput(assignment.opensAt)} className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Due</span>
                    <input name="dueAt" type="datetime-local" required defaultValue={momentInput(assignment.dueAt)} className="ui-input mt-1" />
                  </label>
                  <label className="block text-sm">
                    <span className="ui-label">Weight in the grade</span>
                    <input name="weight" type="number" min={0} max={MAX_WEIGHT} step="any" required defaultValue={assignment.weight} className="ui-input mt-1" />
                  </label>
                </div>
                <fieldset>
                  <legend className="ui-label">Assigned to</legend>
                  <div className="ui-checks mt-2">
                    {classroom.students.map((s) => (
                      <label key={s.learnerId}>
                        <input type="checkbox" name="student" value={s.learnerId} defaultChecked={assigned.has(s.learnerId)} />
                        <span>
                          {s.learner.name}
                          <span className="block text-xs text-muted">{s.learner.email}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Unticking a student removes it from their list, unless they have already handed in work or been graded.
                  </p>
                </fieldset>
                <button className="ui-btn">Save changes</button>
              </form>
            </details>
          </section>
        )}

        {mayDelete && (
          <section aria-labelledby="delete-heading" className="ui-card p-6">
            <h2 id="delete-heading" className="text-lg font-bold">Delete this assignment</h2>
            <p className="mt-1 text-sm text-muted">
              Deleting removes the assignment with every student&rsquo;s work and grade for it. This cannot be undone.
            </p>
            <form action={deleteAssignment} className="mt-3 flex flex-wrap items-center gap-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <input type="hidden" name="assignmentId" value={assignment.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" /> Yes, delete it and its work
              </label>
              <button className="ui-btn-ghost">Delete assignment</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function AssignmentPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Assignment {...props} />
    </Suspense>
  );
}
