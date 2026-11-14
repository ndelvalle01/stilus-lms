"use client";

import { useEffect, useRef, useState } from "react";
import { submitAttempt } from "@/app/exams/actions";

type Question = { id: number; prompt: string; choices: { id: number; text: string }[] };
type Props = { attemptId: number; deadline: number | null; questions: Question[] };

export default function ExamForm({ attemptId, deadline, questions }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const autoSubmitted = useRef(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0 && !autoSubmitted.current) {
        autoSubmitted.current = true;
        formRef.current?.requestSubmit(); // time is up: hand in whatever is answered
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  return (
    <form ref={formRef} action={submitAttempt} className="mt-6">
      <input type="hidden" name="attemptId" value={attemptId} />

      {deadline !== null && (
        <p className="sticky top-0 border-b bg-white py-2 font-semibold text-black" role="timer">
          Time remaining:{" "}
          {remaining === null
            ? "…"
            : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}
        </p>
      )}

      <ol className="mt-4 space-y-8">
        {questions.map((q, i) => (
          <li key={q.id}>
            <fieldset>
              <legend className="font-semibold">
                {i + 1}. {q.prompt}
              </legend>
              <div className="mt-2 space-y-2">
                {q.choices.map((c) => (
                  <label key={c.id} className="flex gap-2 rounded border border-gray-400 px-3 py-2">
                    <input type="radio" name={`q-${q.id}`} value={c.id} />
                    <span>{c.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      <p className="mt-6 text-sm">Unanswered questions count as incorrect.</p>
      <button className="mt-2 rounded border px-4 py-2 font-semibold">Submit exam</button>
    </form>
  );
}
