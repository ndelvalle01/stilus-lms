import { Suspense } from "react";
import { PanelsSkeleton } from "@/app/Skeletons";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import Banner, { chapterFrame } from "@/app/Banner";
import ExamForm from "./ExamForm";
import { requireCourse } from "@/lib/access";
import RichText from "@/app/RichText";

type Props = { params: Promise<{ id: string; attemptId: string }> };

const CARD = "ui-card";

async function AttemptView({ params }: Props) {
  const { id, attemptId } = await params;
  const examId = Number(id);
  const attemptNumber = Number(attemptId);
  if (!Number.isInteger(examId) || !Number.isInteger(attemptNumber)) notFound();

  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptNumber },
    include: {
      responses: true,
      assessment: {
        include: {
          module: { include: { course: true } },
          questions: {
            orderBy: { position: "asc" },
            include: { choices: { orderBy: { position: "asc" } } },
          },
        },
      },
    },
  });
  if (!attempt || attempt.assessmentId !== examId) notFound();
  const learner = await requireCourse(attempt.assessment.module.courseId);
  if (attempt.learnerId !== learner.id) notFound();
  const exam = attempt.assessment;
  const { theme, crumbs } = chapterFrame(exam.module.course, exam.module);

  // Still in progress: send the questions WITHOUT the answer key.
  if (!attempt.submittedAt) {
    const deadline =
      exam.timeLimitMinutes === null
        ? null
        : attempt.startedAt.getTime() + exam.timeLimitMinutes * 60_000;
    return (
      <>
        <Banner
          crumbs={crumbs}
          title={exam.title}
          subtitle={`Exam in progress · ${exam.questions.length} questions`}
          bar={theme.bar}
        />
        <div className="mx-auto w-full max-w-6xl px-6 py-8">
          <main className={`max-w-3xl ${CARD} p-6 sm:p-8`}>
            <ExamForm
              attemptId={attempt.id}
              deadline={deadline}
              buttonClass={theme.exam}
              questions={exam.questions.map((q) => ({
                id: q.id,
                prompt: q.prompt,
                choices: q.choices.map((c) => ({ id: c.id, text: c.text })),
              }))}
            />
          </main>
        </div>
      </>
    );
  }

  // Submitted: show the score and a full review.
  const picked = new Map(attempt.responses.map((r) => [r.questionId, r.choiceId]));
  const correct = exam.questions.filter(
    (q) => q.choices.find((c) => c.id === picked.get(q.id))?.isCorrect
  ).length;

  return (
    <>
      <Banner
        crumbs={crumbs}
        title={`${exam.title}: review`}
        subtitle={`Submitted ${attempt.submittedAt.toLocaleString()}`}
        tabs={[
          { label: "⌂ Course home", href: `/courses/${exam.module.course.slug}` },
          { label: "← Back to exam", href: `/exams/${exam.id}` },
        ]}
        bar={theme.bar}
      />

      <div className="mx-auto w-full max-w-6xl px-6 py-8">
        <main className="max-w-3xl space-y-6">
          <section className={`${CARD} p-6 sm:p-8`}>
            <p className="ui-label">Score for this attempt</p>
            <p className="mt-1 text-4xl font-bold">{(attempt.score ?? 0).toFixed(0)}%</p>
            <p className="mt-2 text-sm text-muted">
              {correct} of {exam.questions.length} correct
            </p>
          </section>

          <ol className="space-y-6">
            {exam.questions.map((q, i) => {
              const pick = picked.get(q.id);
              return (
                <li key={q.id} className={`${CARD} p-6 sm:p-8`}>
                  <p className="font-semibold">
                    {i + 1}. <RichText text={q.prompt} />
                  </p>
                  <ul className="mt-3 space-y-2">
                    {q.choices.map((c) => {
                      const mine = c.id === pick;
                      let style = "border-line";
                      let note = "";
                      if (c.isCorrect) {
                        style = "border-green-600 bg-green-600/15";
                        note = mine ? "✓ Your answer (correct)" : "✓ Correct answer";
                      } else if (mine) {
                        style = "border-red-600 bg-red-600/15";
                        note = "✗ Your answer";
                      }
                      return (
                        <li key={c.id} className={`rounded-[var(--radius-sm)] border px-3 py-2 ${style}`}>
                          <RichText text={c.text} />
                          {note && <span className="ml-2 text-sm font-semibold">{note}</span>}
                        </li>
                      );
                    })}
                  </ul>
                  {pick === undefined && <p className="mt-3 text-sm font-semibold">Not answered.</p>}
                  <p className="mt-3 text-sm text-muted"><RichText text={q.explanation} /></p>
                </li>
              );
            })}
          </ol>
        </main>
      </div>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <AttemptView params={params} />
    </Suspense>
  );
}
