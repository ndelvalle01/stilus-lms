"use client";

import { useEffect, useRef, useState } from "react";
import { submitAttempt } from "@/app/exams/actions";

type Question = { id: number; prompt: string; choices: { id: number; text: string }[] };
type Props = { attemptId: number; deadline: number | null; questions: Question[]; buttonClass: string };

export default function ExamForm({ attemptId, deadline, questions, buttonClass }: Props) {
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
    <form ref={formRef} action={submitAttempt}>
      <input type="hidden" name="attemptId" value={attemptId} />

      {deadline !== null && (
        <p
          role="timer"
          className="sticky top-0 z-10 -mx-2 mb-6 rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-black shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          Time remaining:{" "}
          {remaining === null
            ? "…"
            : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}
        </p>
      )}

      <ol className="space-y-8">
        {questions.map((q, i) => (
          <li key={q.id}>
            <fieldset>
              <legend className="font-semibold">
                {i + 1}. {q.prompt}
              </legend>
              <div className="mt-3 space-y-2">
                {q.choices.map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer gap-3 rounded-lg border border-slate-300 px-3 py-2 hover:bg-slate-500/10 has-[:checked]:bg-slate-500/15 has-[:checked]:font-semibold dark:border-slate-700"
                  >
                    <input type="radio" name={`q-${q.id}`} value={c.id} />
                    <span>{c.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      <p className="mt-8 text-sm">Unanswered questions count as incorrect.</p>
      <button className={`mt-3 rounded-full px-5 py-2 font-semibold ${buttonClass}`}>Submit exam</button>
    </form>
  );
}
