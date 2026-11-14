"use client";

import { useState } from "react";

type Choice = { id: number; text: string; isCorrect: boolean };
type Question = { id: number; prompt: string; explanation: string | null; choices: Choice[] };

export default function Exercise({ title, questions }: { title: string; questions: Question[] }) {
  // Maps a question's id to the id of the choice the learner picked.
  const [picked, setPicked] = useState<Record<number, number>>({});

  const answered = Object.keys(picked).length;
  const correct = questions.filter(
    (q) => q.choices.find((c) => c.id === picked[q.id])?.isCorrect
  ).length;

  return (
    <section className="mt-12 border-t pt-6">
      <h2 className="text-2xl font-bold">{title}</h2>
      <ol className="mt-4 space-y-6">
        {questions.map((q, i) => {
          const pick = picked[q.id];
          const done = pick !== undefined;
          const right = done && q.choices.find((c) => c.id === pick)?.isCorrect;
          return (
            <li key={q.id}>
              <p className="font-semibold">
                {i + 1}. {q.prompt}
              </p>
              <div className="mt-2 space-y-2">
                {q.choices.map((c) => {
                  let style = "border-gray-400";
                  if (done && c.isCorrect) style = "border-green-600 bg-green-600/15";
                  else if (done && c.id === pick) style = "border-red-600 bg-red-600/15";
                  return (
                    <button
                      key={c.id}
                      disabled={done}
                      onClick={() => setPicked({ ...picked, [q.id]: c.id })}
                      className={`block w-full rounded border px-3 py-2 text-left ${style} ${done ? "" : "hover:bg-gray-500/10"}`}
                    >
                      {c.text}
                    </button>
                  );
                })}
              </div>
              {done && (
                <p className="mt-2 text-sm" role="status">
                  <strong>{right ? "Correct." : "Not quite."}</strong> {q.explanation}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {answered === questions.length && (
        <div className="mt-6">
          <p className="font-semibold">
            Score: {correct} of {questions.length}
          </p>
          <button className="mt-2 rounded border px-3 py-1 text-sm" onClick={() => setPicked({})}>
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
