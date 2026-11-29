"use client";

import { useEffect, useRef, useState } from "react";
import { recordExerciseResult } from "@/app/progress/actions";
import RichText from "@/app/RichText";

type Choice = { id: number; text: string; isCorrect: boolean };
type Question = { id: number; prompt: string; explanation: string | null; choices: Choice[] };
type Props = { assessmentId: number; title: string; questions: Question[] };

export default function Exercise({ assessmentId, title, questions }: Props) {
  // Maps a question's id to the id of the choice the learner picked.
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [saved, setSaved] = useState<"idle" | "saved" | "guest">("idle");
  const reported = useRef(false);

  const answered = Object.keys(picked).length;
  const correct = questions.filter(
    (q) => q.choices.find((c) => c.id === picked[q.id])?.isCorrect
  ).length;
  const finished = questions.length > 0 && answered === questions.length;

  // Report the result once each time the set is completed.
  useEffect(() => {
    if (!finished || reported.current) return;
    reported.current = true;
    recordExerciseResult(assessmentId, correct)
      .then((r) => setSaved(r.saved ? "saved" : "guest"))
      .catch(() => setSaved("idle"));
  }, [finished, assessmentId, correct]);

  function retry() {
    reported.current = false;
    setSaved("idle");
    setPicked({});
  }

  return (
    <section>
      <h2 className="text-2xl font-bold">{title}</h2>
      <ol className="mt-4 space-y-6">
        {questions.map((q, i) => {
          const pick = picked[q.id];
          const done = pick !== undefined;
          const right = done && q.choices.find((c) => c.id === pick)?.isCorrect;
          return (
            <li key={q.id}>
              <p className="font-semibold">
                {i + 1}. <RichText text={q.prompt} />
              </p>
              <div className="mt-2 space-y-2">
                {q.choices.map((c) => {
                  let style = "";
                  if (done && c.isCorrect) style = "border-green-600 bg-green-600/15";
                  else if (done && c.id === pick) style = "border-red-600 bg-red-600/15";
                  return (
                    <button
                      key={c.id}
                      disabled={done}
                      onClick={() => setPicked({ ...picked, [q.id]: c.id })}
                      className={`ui-choice block w-full px-3 py-2 text-left ${style} ${done ? "pointer-events-none" : "cursor-pointer"}`}
                    >
                      <RichText text={c.text} />
                    </button>
                  );
                })}
              </div>
              {done && (
                <p className="mt-2 text-sm" role="status">
                  <strong>{right ? "Correct." : "Not quite."}</strong> <RichText text={q.explanation} />
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {finished && (
        <div className="mt-6">
          <p className="font-semibold">
            Score: {correct} of {questions.length}
          </p>
          <p className="mt-1 text-sm text-muted" role="status">
            {saved === "saved" && "Saved to your dashboard."}
            {saved === "guest" && "Sign in to save your results."}
          </p>
          <button className="ui-btn-ghost mt-2 text-sm" onClick={retry}>
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
