"use client";

import { useState } from "react";
import RichText from "@/app/RichText";

type Choice = { id: number; text: string; isCorrect: boolean };
type Question = { id: number; prompt: string; explanation: string | null; choices: Choice[] };

// "Quick check": one practice question from this lesson's own exercise set,
// answered in place. Nothing here is scored or recorded.
export default function QuickCheck(props: { questions: Question[]; start: number; badge: string; setHref: string }) {
  const { questions, badge, setHref } = props;
  const [at, setAt] = useState(props.start % questions.length);
  const [pick, setPick] = useState<number | null>(null);
  const q = questions[at];
  const right = pick !== null && q.choices.find((c) => c.id === pick)?.isCorrect;

  return (
    <section aria-label="Quick check" className="ui-card p-4">
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>Quick check</span>
      <p className="mt-3 text-sm font-semibold">
        <RichText text={q.prompt} />
      </p>
      <div className="mt-2 space-y-1.5">
        {q.choices.map((c) => {
          let style = "";
          if (pick !== null && c.isCorrect) style = "border-green-600 bg-green-600/15";
          else if (pick === c.id) style = "border-red-600 bg-red-600/15";
          return (
            <button
              key={c.id}
              type="button"
              disabled={pick !== null}
              onClick={() => setPick(c.id)}
              className={`ui-choice block w-full px-3 py-1.5 text-left text-sm ${style} ${pick !== null ? "pointer-events-none" : "cursor-pointer"}`}
            >
              <RichText text={c.text} />
            </button>
          );
        })}
      </div>
      {pick !== null && (
        <p className="mt-2 text-xs" role="status">
          <strong>{right ? "Correct." : "Not quite."}</strong> <RichText text={q.explanation} />
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        {questions.length > 1 ? (
          <button
            type="button"
            className="ui-tool"
            onClick={() => {
              setAt((at + 1) % questions.length);
              setPick(null);
            }}
          >
            Another question
          </button>
        ) : (
          <span />
        )}
        <a className="ui-link" href={setHref}>
          Full practice set →
        </a>
      </div>
    </section>
  );
}
