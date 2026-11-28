import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { weightedScore } from "@/lib/scoring";
import { startAttempt } from "@/app/exams/actions";
import Banner, { chapterFrame } from "@/app/Banner";

type Props = { params: Promise<{ id: string }> };

const CARD =
  "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";

async function ExamOverview({ params }: Props) {
  const { id } = await params;
  const examId = Number(id);
  if (!Number.isInteger(examId)) notFound();

  const exam = await prisma.assessment.findFirst({
    where: { id: examId, kind: "EXAM" },
    include: {
      module: {
        include: {
          course: true,
          lessons: { orderBy: { position: "asc" }, take: 1, select: { id: true } },
        },
      },
      _count: { select: { questions: true } },
    },
  });
  if (!exam) notFound();

  const learner = await getCurrentLearner();
  const attempts = learner
    ? await prisma.attempt.findMany({
        where: { assessmentId: exam.id, learnerId: learner.id, submittedAt: { not: null } },
        orderBy: { submittedAt: "asc" },
      })
    : [];
  const overall = weightedScore(attempts.map((a) => a.score ?? 0));

  const { theme, crumbs } = chapterFrame(exam.module.course, exam.module);
  const firstLesson = exam.module.lessons[0];
  const tabs = [
    { label: "⌂ Course home", href: `/courses/${exam.module.course.slug}` },
    ...(firstLesson ? [{ label: "← Back to chapter", href: `/lessons/${firstLesson.id}` }] : []),
  ];
  const limit = exam.timeLimitMinutes ? `${exam.timeLimitMinutes} minute time limit` : "No time limit";

  return (
    <>
      <Banner
        crumbs={crumbs}
        title={exam.title}
        subtitle={`${exam._count.questions} questions · ${limit}`}
        tabs={tabs}
        bar={theme.bar}
      />

      <div className="mx-auto max-w-6xl px-6 py-8">
        <main className="max-w-3xl space-y-6">
          <section className={`${CARD} p-6 sm:p-8`}>
            <p className="text-sm">Weighted score</p>
            <p className="mt-1 text-4xl font-bold">
              {overall === null ? "—" : `${overall.toFixed(1)}%`}
            </p>
            <p className="mt-2 text-sm">
              {attempts.length === 0
                ? "No attempts yet."
                : `Across ${attempts.length} attempt${attempts.length === 1 ? "" : "s"}.`}{" "}
              Recent attempts count more: attempt 1 has weight 1, attempt 2 has weight 2, and so on.
            </p>
            <form action={startAttempt} className="mt-6">
              <input type="hidden" name="assessmentId" value={exam.id} />
              <button className={`rounded-full px-5 py-2 font-semibold ${theme.exam}`}>
                {attempts.length > 0 ? "Retake exam" : "Start exam"}
              </button>
            </form>
          </section>

          {attempts.length > 0 && (
            <section className={`${CARD} p-6 sm:p-8`}>
              <h2 className="text-xl font-bold">Attempts</h2>
              <table className="mt-4 w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-300 dark:border-slate-700">
                    <th className="py-2">Attempt</th>
                    <th>Submitted</th>
                    <th>Score</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a, i) => (
                    <tr key={a.id} className="border-b border-slate-200 dark:border-slate-800">
                      <td className="py-2">{i + 1}</td>
                      <td>{a.submittedAt?.toLocaleString()}</td>
                      <td className="font-semibold">{(a.score ?? 0).toFixed(0)}%</td>
                      <td className="text-right">
                        <a className="underline" href={`/exams/${exam.id}/attempts/${a.id}`}>Review</a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </main>
      </div>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<p className="p-8">Loading exam…</p>}>
      <ExamOverview params={params} />
    </Suspense>
  );
}
