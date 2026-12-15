import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCourse } from "@/lib/access";
import { requireLearner } from "@/lib/auth";
import { MAX_ANSWER, dueText, isLate, momentText, workLabel, workState } from "@/lib/assignments";
import Banner from "@/app/Banner";
import RichText from "@/app/RichText";
import { PanelsSkeleton } from "@/app/Skeletons";
import { saveWork } from "../actions";
import RubricView from "../RubricView";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

// One assignment as the student it was set for sees it: the task, their answer, and the grade.
async function MyAssignment({ params, searchParams }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const work = await prisma.assignmentWork.findFirst({
    // Only their own copy, and only while they still sit in the classroom.
    where: { assignmentId: id, learnerId: me.id, assignment: { classroom: { students: { some: { learnerId: me.id } } } } },
    include: {
      rubricScores: { select: { criterionId: true, levelId: true, comment: true } },
      assignment: {
        include: {
          rubric: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              levels: { orderBy: { position: "asc" }, select: { id: true, label: true, description: true, points: true } },
            },
          },
          lesson: { select: { id: true, title: true, module: { select: { position: true } } } },
          classroom: { select: { name: true, status: true, courseId: true, teacher: { select: { name: true } }, course: { select: { title: true, slug: true } } } },
        },
      },
    },
  });
  if (!work) notFound();
  const a = work.assignment;
  await requireCourse(a.classroom.courseId);
  const now = new Date();
  if (now.getTime() < a.opensAt.getTime()) notFound(); // not open yet
  const { ok, error } = await searchParams;
  const closed = a.classroom.status !== "OPEN";
  const graded = work.score !== null;
  const handedIn = work.submittedAt !== null;
  const mayWrite = !closed && !graded;

  return (
    <>
      <Banner
        crumbs={[{ label: "My assignments", href: "/assignments" }]}
        title={a.title}
        subtitle={`${a.classroom.course.title} · Chapter ${a.lesson.module.position} · ${a.lesson.title} · set by ${a.classroom.teacher.name}`}
        tabs={[
          { label: "← My assignments", href: "/assignments" },
          { label: "Open the lesson", href: `/lessons/${a.lesson.id}` },
        ]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Status</dt><dd className="text-base"><span className={`ui-status ui-work-${workState(a, work, now)}`}>{workLabel(a, work, now)}</span></dd></div>
            <div><dt>Due</dt><dd className="text-base">{momentText(a.dueAt)}</dd></div>
            {handedIn && <div><dt>Handed in</dt><dd className="text-base">{momentText(work.submittedAt!)}{isLate(a, work) ? " (late)" : ""}</dd></div>}
            {graded && <div><dt>Grade</dt><dd>{work.score}%</dd></div>}
          </dl>
          {!handedIn && !closed && (
            <p className="mt-3 text-sm text-muted">
              This is {dueText(a.dueAt, now)}. Work handed in after the due time is still accepted and is marked late.
            </p>
          )}
          <h2 className="mt-6 font-semibold">What to do</h2>
          <div className="ui-prose-block mt-2"><RichText text={a.instructions} /></div>
          {a.rubric.length > 0 && !graded && (
            <>
              <h2 className="mt-6 font-semibold">How it will be graded</h2>
              <p className="mt-1 text-sm text-muted">
                Your teacher will pick a level for each criterion. Your grade is the points you earn as a percent of the most possible.
              </p>
              <div className="mt-3"><RubricView criteria={a.rubric} /></div>
            </>
          )}
        </section>

        {graded && (
          <section aria-labelledby="grade-heading" className="ui-card p-6">
            <h2 id="grade-heading" className="text-xl font-bold">Your grade: {work.score}%</h2>
            {a.rubric.length > 0 && work.rubricScores.length > 0 && (
              <div className="mt-4"><RubricView criteria={a.rubric} picks={work.rubricScores} /></div>
            )}
            {work.feedback ? (
              <>
                <p className="mt-3 text-sm font-semibold">Feedback from your teacher</p>
                <div className="ui-answer mt-1">{work.feedback}</div>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">Your teacher left no written feedback.</p>
            )}
          </section>
        )}

        <section aria-labelledby="answer-heading" className="ui-card p-6">
          <h2 id="answer-heading" className="text-xl font-bold">Your answer</h2>
          {mayWrite ? (
            <form action={saveWork} className="mt-3">
              <input type="hidden" name="assignmentId" value={a.id} />
              {!graded && work.feedback && (
                <p className="ui-flash ui-flash-ok mb-3 text-sm">Your teacher returned this for more work: {work.feedback}</p>
              )}
              <label className="block text-sm">
                <span className="sr-only">Your answer</span>
                <textarea name="answer" rows={14} maxLength={MAX_ANSWER} defaultValue={work.answer} className="ui-input" />
              </label>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button name="intent" value="hand-in" className="ui-btn">{handedIn ? "Hand in again" : "Hand in"}</button>
                {!handedIn && <button name="intent" value="draft" className="ui-btn-ghost">Save draft</button>}
                <span className="text-xs text-muted">
                  {handedIn
                    ? "You can replace your answer until your teacher grades it."
                    : "A draft is kept for you but your teacher cannot see it until you hand it in."}
                </span>
              </div>
            </form>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                {graded
                  ? "This work has been graded, so it can no longer be changed."
                  : "This classroom is closed, so work can no longer be handed in."}
              </p>
              {work.answer.trim() ? <div className="ui-answer mt-3">{work.answer}</div> : <p className="mt-3 text-sm text-muted">Nothing was handed in.</p>}
            </>
          )}
        </section>
      </main>
    </>
  );
}

export default function MyAssignmentPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <MyAssignment {...props} />
    </Suspense>
  );
}
