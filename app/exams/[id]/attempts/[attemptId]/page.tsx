import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import ExamForm from "./ExamForm";

type Props = { params: Promise<{ id: string; attemptId: string }> };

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
          questions: {
            orderBy: { position: "asc" },
            include: { choices: { orderBy: { position: "asc" } } },
          },
        },
      },
    },
  });
  if (!attempt || attempt.assessmentId !== examId) notFound();
  const exam = attempt.assessment;

  // Still in progress: send the questions WITHOUT the answer key.
  if (!attempt.submittedAt) {
    const deadline =
      exam.timeLimitMinutes === null
        ? null
        : attempt.startedAt.getTime() + exam.timeLimitMinutes * 60_000;
    return (
      <>
        <h1 className="text-3xl font-bold">{exam.title}</h1>
        <ExamForm
          attemptId={attempt.id}
          deadline={deadline}
          questions={exam.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            choices: q.choices.map((c) => ({ id: c.id, text: c.text })),
          }))}
        />
      </>
    );
  }

  // Submitted: show the score and a full review.
  const picked = new Map(attempt.responses.map((r) => [r.questionId, r.choiceId]));
  return (
    <>
      <a className="text-sm underline" href={`/exams/${exam.id}`}>← Back to exam</a>
      <h1 className="mt-6 text-3xl font-bold">{exam.title}: review</h1>
      <p className="mt-2 text-xl">
        Score: <strong>{(attempt.score ?? 0).toFixed(0)}%</strong>
      </p>

      <ol className="mt-6 space-y-8">
        {exam.questions.map((q, i) => {
          const pick = picked.get(q.id);
          return (
            <li key={q.id}>
              <p className="font-semibold">
                {i + 1}. {q.prompt}
              </p>
              <ul className="mt-2 space-y-2">
                {q.choices.map((c) => {
                  const mine = c.id === pick;
                  let style = "border-gray-400";
                  let note = "";
                  if (c.isCorrect) {
                    style = "border-green-600 bg-green-600/15";
                    note = mine ? "✓ Your answer (correct)" : "✓ Correct answer";
                  } else if (mine) {
                    style = "border-red-600 bg-red-600/15";
                    note = "✗ Your answer";
                  }
                  return (
                    <li key={c.id} className={`rounded border px-3 py-2 ${style}`}>
                      {c.text}
                      {note && <span className="ml-2 text-sm font-semibold">{note}</span>}
                    </li>
                  );
                })}
              </ul>
              {pick === undefined && <p className="mt-2 text-sm font-semibold">Not answered.</p>}
              <p className="mt-2 text-sm">{q.explanation}</p>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <Suspense fallback={<p>Loading…</p>}>
        <AttemptView params={params} />
      </Suspense>
    </main>
  );
}
