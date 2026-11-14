import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { findDefaultLearner } from "@/lib/learner";
import { weightedScore } from "@/lib/scoring";
import { startAttempt } from "@/app/exams/actions";

type Props = { params: Promise<{ id: string }> };

async function ExamOverview({ params }: Props) {
  const { id } = await params;
  const examId = Number(id);
  if (!Number.isInteger(examId)) notFound();

  const exam = await prisma.assessment.findFirst({
    where: { id: examId, kind: "EXAM" },
    include: { module: true, _count: { select: { questions: true } } },
  });
  if (!exam) notFound();

  const learner = await findDefaultLearner();
  const attempts = learner
    ? await prisma.attempt.findMany({
        where: { assessmentId: exam.id, learnerId: learner.id, submittedAt: { not: null } },
        orderBy: { submittedAt: "asc" },
      })
    : [];
  const overall = weightedScore(attempts.map((a) => a.score ?? 0));

  return (
    <>
      <a className="text-sm underline" href="/">← Course outline</a>
      <p className="mt-6 text-sm">
        Chapter {exam.module.position}: {exam.module.title}
      </p>
      <h1 className="text-3xl font-bold">{exam.title}</h1>
      <p className="mt-2">
        {exam._count.questions} questions ·{" "}
        {exam.timeLimitMinutes ? `${exam.timeLimitMinutes} minute time limit` : "No time limit"}
      </p>

      <p className="mt-6 text-lg">
        Weighted score:{" "}
        <strong>{overall === null ? "no attempts yet" : `${overall.toFixed(1)}%`}</strong>
      </p>
      <p className="text-xs">Recent attempts count more: attempt 1 has weight 1, attempt 2 has weight 2, and so on.</p>

      {attempts.length > 0 && (
        <table className="mt-4 w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-1">Attempt</th>
              <th>Submitted</th>
              <th>Score</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((a, i) => (
              <tr key={a.id} className="border-b">
                <td className="py-1">{i + 1}</td>
                <td>{a.submittedAt?.toLocaleString()}</td>
                <td>{(a.score ?? 0).toFixed(0)}%</td>
                <td>
                  <a className="underline" href={`/exams/${exam.id}/attempts/${a.id}`}>Review</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form action={startAttempt} className="mt-6">
        <input type="hidden" name="assessmentId" value={exam.id} />
        <button className="rounded border px-4 py-2 font-semibold">
          {attempts.length > 0 ? "Retake exam" : "Start exam"}
        </button>
      </form>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <Suspense fallback={<p>Loading exam…</p>}>
        <ExamOverview params={params} />
      </Suspense>
    </main>
  );
}
