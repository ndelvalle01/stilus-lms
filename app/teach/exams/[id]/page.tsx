import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { mayOpenCourse } from "@/lib/access";
import Banner, { chapterFrame } from "@/app/Banner";
import RichText from "@/app/RichText";
import { PanelsSkeleton } from "@/app/Skeletons";
import {
  copyQuestion,
  deleteExam,
  deleteQuestion,
  markVerified,
  moveQuestion,
  publishExam,
  reopenExam,
  retireExam,
  returnToAuthor,
  saveQuestion,
  submitForReview,
  updateExamDetails,
  verifyQuestion,
} from "@/app/teach/actions";
import { MAX_CHOICES, MIN_QUESTIONS, STATUS_LABEL, questionProblems } from "@/app/teach/rules";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lesson?: string; edit?: string; ok?: string; error?: string }>;
};

const NEXT_STEP: Record<string, string> = {
  DRAFT: "Add questions from the chapter's lessons, then submit the exam for review.",
  IN_REVIEW: "A teacher other than the author checks each question against its lesson and verifies it.",
  VERIFIED: "Every question has been verified. The exam can be published to its course.",
  PUBLISHED: "Learners can take this exam from its chapter.",
  RETIRED: "Hidden from learners. Attempts already taken are kept.",
};

async function Builder({ params, searchParams }: Props) {
  const examId = Number((await params).id);
  if (!Number.isInteger(examId)) notFound();
  const me = await getCurrentLearner();
  if (!me || !(await can(me, "exam", "read"))) notFound();

  const exam = await prisma.assessment.findFirst({
    where: { id: examId, kind: "EXAM", authorId: { not: null } },
    include: {
      author: { select: { id: true, name: true } },
      verifiedBy: { select: { name: true } },
      module: {
        include: {
          course: true,
          lessons: { orderBy: { position: "asc" }, select: { id: true, title: true, position: true } },
        },
      },
      questions: {
        orderBy: { position: "asc" },
        include: {
          choices: { orderBy: { position: "asc" } },
          sourceLesson: { select: { id: true, title: true } },
          verifiedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!exam) notFound();
  if (!(await mayOpenCourse(me, exam.module.courseId))) notFound();

  const query = await searchParams;
  const [mayCreate, mayUpdate, mayDelete, mayAssign] = await Promise.all([
    can(me, "exam", "create"),
    can(me, "exam", "update"),
    can(me, "exam", "delete"),
    can(me, "exam", "assign"),
  ]);
  const isAdmin = me.role === "ADMIN";
  const isAuthor = exam.authorId === me.id;
  const owns = isAuthor || isAdmin;
  const draft = exam.status === "DRAFT";
  const editing = draft && owns && mayUpdate;
  const reviewing = exam.status === "IN_REVIEW" && mayUpdate && (!isAuthor || isAdmin);

  const lessons = exam.module.lessons;
  const editId = editing ? Number(query.edit) : NaN;
  const edited = exam.questions.find((q) => q.id === editId) ?? null;
  const wanted = Number(query.lesson) || edited?.sourceLessonId || lessons[0]?.id;
  const picked = lessons.find((l) => l.id === wanted) ?? lessons[0] ?? null;
  const lesson = picked
    ? await prisma.lesson.findUnique({ where: { id: picked.id }, select: { id: true, title: true, content: true } })
    : null;
  // Practice questions this lesson already has, which the author may copy in.
  const pool =
    lesson && editing && mayCreate
      ? await prisma.question.findMany({
          where: { assessment: { kind: "EXERCISE", status: "PUBLISHED", lessonId: lesson.id } },
          orderBy: [{ assessmentId: "asc" }, { position: "asc" }],
          include: { choices: { orderBy: { position: "asc" } } },
        })
      : [];
  const inExam = new Set(exam.questions.map((q) => q.prompt));

  const verified = exam.questions.filter((q) => q.verifiedById !== null).length;
  const unsound = exam.questions.filter((q) => questionProblems(q).length > 0).length;
  const ready = exam.questions.length >= MIN_QUESTIONS && unsound === 0;
  const { theme, crumbs } = chapterFrame(exam.module.course, exam.module);
  const self = (extra: string) => `/teach/exams/${exam.id}${extra}`;
  const hidden = <input type="hidden" name="examId" value={exam.id} />;
  const choiceSlots = Array.from({ length: MAX_CHOICES }, (_, i) => edited?.choices[i] ?? null);
  const correctSlot = edited ? edited.choices.findIndex((c) => c.isCorrect) + 1 : 0;

  return (
    <>
      <Banner
        crumbs={[{ label: "Exam Builder", href: "/teach" }, ...crumbs]}
        title={exam.title}
        subtitle={`${STATUS_LABEL[exam.status]} · ${exam.questions.length} ${
          exam.questions.length === 1 ? "question" : "questions"
        } · by ${exam.author?.name ?? "unknown"}`}
        tabs={[
          { label: "← All exams", href: "/teach" },
          { label: "⌂ Course home", href: `/courses/${exam.module.course.slug}` },
        ]}
        bar={theme.bar}
      />
      <main className="ui-rise mx-auto w-full max-w-[90rem] space-y-6 px-6 py-8">
        {query.ok && <p className="ui-flash ui-flash-ok" role="status">{query.ok}</p>}
        {query.error && <p className="ui-flash ui-flash-error" role="alert">{query.error}</p>}

        {/* Where the exam stands and what can be done next */}
        <section aria-label="Exam status" className="ui-card p-5">
          <ol className="ui-steps" aria-label="Progress">
            {["DRAFT", "IN_REVIEW", "VERIFIED", "PUBLISHED"].map((s) => (
              <li key={s} aria-current={exam.status === s ? "step" : undefined}>{STATUS_LABEL[s]}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm">{NEXT_STEP[exam.status]}</p>
          {exam.status !== "DRAFT" && (
            <p className="mt-1 text-sm text-muted">
              {verified} of {exam.questions.length} questions verified
              {exam.verifiedBy ? ` · exam verified by ${exam.verifiedBy.name}` : ""}
            </p>
          )}
          {exam.reviewNote && draft && (
            <p className="ui-flash ui-flash-error mt-3">
              <strong>Returned by the reviewer:</strong> {exam.reviewNote}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {editing && (
              <form action={submitForReview}>
                {hidden}
                <button className="ui-btn" disabled={!ready} title={ready ? undefined : `Needs at least ${MIN_QUESTIONS} sound questions`}>
                  Submit for review
                </button>
              </form>
            )}
            {reviewing && (
              <form action={markVerified}>
                {hidden}
                <button className="ui-btn" disabled={verified < exam.questions.length}>Mark exam verified</button>
              </form>
            )}
            {(exam.status === "VERIFIED" || exam.status === "RETIRED") && mayAssign && exam.verifiedById !== null && (
              <form action={publishExam}>
                {hidden}
                <button className="ui-btn">
                  Publish to {exam.module.course.title}, Chapter {exam.module.position}
                </button>
              </form>
            )}
            {(exam.status === "IN_REVIEW" || exam.status === "VERIFIED") && owns && mayUpdate && (
              <form action={reopenExam}>
                {hidden}
                <button className="ui-btn-ghost">Reopen as draft</button>
              </form>
            )}
            {exam.status === "PUBLISHED" && owns && mayAssign && (
              <form action={retireExam}>
                {hidden}
                <button className="ui-btn-ghost">Retire</button>
              </form>
            )}
            {exam.status === "PUBLISHED" && (
              <a className="ui-link text-sm" href={`/exams/${exam.id}`}>See it as a learner →</a>
            )}
            {exam.status !== "PUBLISHED" && owns && mayDelete && (
              <form action={deleteExam} className="ml-auto">
                {hidden}
                <button className="ui-tool">Delete exam</button>
              </form>
            )}
          </div>
          {editing && !ready && (
            <p className="mt-2 text-xs text-muted">
              To submit: at least {MIN_QUESTIONS} questions, each linked to a lesson, with 3 to {MAX_CHOICES} choices
              and one marked correct.
            </p>
          )}

          {reviewing && (
            <form action={returnToAuthor} className="mt-4 flex flex-wrap items-end gap-3">
              {hidden}
              <label className="block min-w-64 flex-1 text-sm">
                <span className="ui-label">Or return it to the author with a note</span>
                <input name="note" className="ui-input mt-1" maxLength={2000} placeholder="What needs changing?" required />
              </label>
              <button className="ui-btn-ghost">Return to author</button>
            </form>
          )}

          {editing && (
            <details className="mt-4 text-sm">
              <summary className="ui-link cursor-pointer">Title and time limit</summary>
              <form action={updateExamDetails} className="mt-3 grid gap-3 sm:grid-cols-[3fr_1fr_auto] sm:items-end">
                {hidden}
                <label className="block">
                  <span className="ui-label">Title</span>
                  <input name="title" defaultValue={exam.title} className="ui-input mt-1" maxLength={200} required />
                </label>
                <label className="block">
                  <span className="ui-label">Minutes</span>
                  <input
                    name="timeLimit"
                    type="number"
                    min={1}
                    max={600}
                    defaultValue={exam.timeLimitMinutes ?? ""}
                    className="ui-input mt-1"
                    placeholder="No limit"
                  />
                </label>
                <button className="ui-btn-ghost">Save</button>
              </form>
            </details>
          )}
        </section>

        <div className="grid gap-6 xl:grid-cols-2">
          {/* The lesson the questions come from */}
          <section aria-label="Lesson" className="ui-card self-start p-5">
            <form method="get" action={self("")} className="flex flex-wrap items-end gap-3">
              <label className="block min-w-56 flex-1 text-sm">
                <span className="ui-label">Lesson in Chapter {exam.module.position}</span>
                <select name="lesson" defaultValue={lesson?.id} className="ui-input mt-1">
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.position}. {l.title}
                    </option>
                  ))}
                </select>
              </label>
              <button className="ui-btn-ghost">Show lesson</button>
              {lesson && (
                <a className="ui-link text-sm" href={`/lessons/${lesson.id}`} target="_blank" rel="noreferrer">
                  Open full lesson ↗
                </a>
              )}
            </form>
            {lesson ? (
              <article
                className="lesson ui-lesson-pane mt-4"
                tabIndex={0}
                aria-label={`Text of ${lesson.title}`}
                dangerouslySetInnerHTML={{ __html: lesson.content }}
              />
            ) : (
              <p className="mt-4 text-sm text-muted">This chapter has no lessons.</p>
            )}

            {pool.length > 0 && (
              <div className="mt-5">
                <h3 className="font-semibold">Practice questions this lesson already has</h3>
                <ul className="mt-2 space-y-3">
                  {pool.map((q) => (
                    <li key={q.id} className="ui-pool">
                      <p className="text-sm font-semibold"><RichText text={q.prompt} /></p>
                      <ul className="mt-1 text-sm">
                        {q.choices.map((c) => (
                          <li key={c.id} className={c.isCorrect ? "ui-right" : "text-muted"}>
                            {c.isCorrect ? "✓ " : "· "}
                            <RichText text={c.text} />
                          </li>
                        ))}
                      </ul>
                      {inExam.has(q.prompt) ? (
                        <span className="mt-2 inline-block text-xs text-muted">Already in this exam</span>
                      ) : (
                        <form action={copyQuestion} className="mt-2">
                          {hidden}
                          <input type="hidden" name="sourceQuestionId" value={q.id} />
                          <button className="ui-tool">Add to exam</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* The exam's questions, and the form that writes them */}
          <section aria-label="Exam questions" className="space-y-4">
            {editing && (mayCreate || edited) && lesson && (
              <form action={saveQuestion} className="ui-card p-5" id="question-form">
                {hidden}
                {edited && <input type="hidden" name="questionId" value={edited.id} />}
                <input type="hidden" name="sourceLessonId" value={lesson.id} />
                <h2 className="text-lg font-bold">{edited ? `Edit question ${edited.position}` : "New question"}</h2>
                <p className="mt-1 text-sm text-muted">
                  Linked to the lesson shown: <strong className="text-ink">{lesson.title}</strong>
                </p>
                <label className="mt-3 block text-sm">
                  <span className="ui-label">Question</span>
                  <textarea
                    key={`p-${edited?.id ?? "new"}`}
                    name="prompt"
                    rows={3}
                    className="ui-input mt-1"
                    defaultValue={edited?.prompt ?? ""}
                    required
                  />
                </label>
                <fieldset className="mt-3">
                  <legend className="ui-label">Choices: fill 3 to {MAX_CHOICES}, and select the correct one</legend>
                  <div className="mt-1 space-y-2">
                    {choiceSlots.map((c, i) => (
                      <div key={`c-${edited?.id ?? "new"}-${i}`} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correct"
                          value={i + 1}
                          defaultChecked={correctSlot === i + 1}
                          required
                          aria-label={`Choice ${i + 1} is correct`}
                        />
                        <input
                          name={`choice${i + 1}`}
                          className="ui-input"
                          defaultValue={c?.text ?? ""}
                          placeholder={`Choice ${i + 1}${i >= 3 ? " (optional)" : ""}`}
                          aria-label={`Choice ${i + 1}`}
                        />
                      </div>
                    ))}
                  </div>
                </fieldset>
                <label className="mt-3 block text-sm">
                  <span className="ui-label">Explanation shown after the exam (optional)</span>
                  <textarea
                    key={`e-${edited?.id ?? "new"}`}
                    name="explanation"
                    rows={2}
                    className="ui-input mt-1"
                    defaultValue={edited?.explanation ?? ""}
                  />
                </label>
                <div className="mt-4 flex items-center gap-3">
                  <button className="ui-btn">{edited ? "Save changes" : "Add question"}</button>
                  {edited && <a className="ui-link text-sm" href={self(`?lesson=${lesson.id}`)}>Cancel</a>}
                </div>
              </form>
            )}

            {exam.questions.length === 0 ? (
              <p className="ui-card p-5 text-sm text-muted">No questions yet.</p>
            ) : (
              <ol className="space-y-4">
                {exam.questions.map((q, i) => {
                  const problems = questionProblems(q);
                  return (
                    <li key={q.id} className={`ui-card p-5 ${q.id === edited?.id ? "ui-editing" : ""}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-semibold">
                          {q.position}. <RichText text={q.prompt} />
                        </p>
                        {exam.status !== "DRAFT" || q.verifiedById !== null ? (
                          <span className={`ui-status ${q.verifiedById !== null ? "ui-status-verified" : "ui-status-in_review"}`}>
                            {q.verifiedById !== null ? `Verified by ${q.verifiedBy?.name ?? "a reviewer"}` : "Not verified"}
                          </span>
                        ) : null}
                      </div>
                      <ul className="mt-2 text-sm">
                        {q.choices.map((c) => (
                          <li key={c.id} className={c.isCorrect ? "ui-right" : "text-muted"}>
                            {c.isCorrect ? "✓ " : "· "}
                            <RichText text={c.text} />
                          </li>
                        ))}
                      </ul>
                      {q.explanation && (
                        <p className="mt-2 text-sm text-muted">
                          <strong>Why:</strong> <RichText text={q.explanation} />
                        </p>
                      )}
                      <p className="mt-2 text-xs text-muted">
                        From the lesson:{" "}
                        {q.sourceLesson ? (
                          <a className="ui-link" href={self(`?lesson=${q.sourceLesson.id}`)}>{q.sourceLesson.title}</a>
                        ) : (
                          "not linked"
                        )}
                      </p>
                      {problems.length > 0 && (
                        <p className="mt-2 text-xs text-red-600">Not ready: {problems.join("; ")}.</p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {editing && (
                          <>
                            <a className="ui-tool" href={self(`?edit=${q.id}#question-form`)}>Edit</a>
                            {i > 0 && (
                              <form action={moveQuestion}>
                                {hidden}
                                <input type="hidden" name="questionId" value={q.id} />
                                <input type="hidden" name="direction" value="up" />
                                <button className="ui-tool" aria-label={`Move question ${q.position} up`}>↑</button>
                              </form>
                            )}
                            {i < exam.questions.length - 1 && (
                              <form action={moveQuestion}>
                                {hidden}
                                <input type="hidden" name="questionId" value={q.id} />
                                <input type="hidden" name="direction" value="down" />
                                <button className="ui-tool" aria-label={`Move question ${q.position} down`}>↓</button>
                              </form>
                            )}
                            {mayDelete && (
                              <form action={deleteQuestion}>
                                {hidden}
                                <input type="hidden" name="questionId" value={q.id} />
                                <button className="ui-tool">Remove</button>
                              </form>
                            )}
                          </>
                        )}
                        {reviewing && (
                          <form action={verifyQuestion}>
                            {hidden}
                            <input type="hidden" name="questionId" value={q.id} />
                            <input type="hidden" name="verified" value={q.verifiedById !== null ? "no" : "yes"} />
                            <button className={q.verifiedById !== null ? "ui-tool" : "ui-btn text-sm"}>
                              {q.verifiedById !== null ? "Undo verification" : "Verify against the lesson"}
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

export default function ExamBuilderPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Builder {...props} />
    </Suspense>
  );
}
