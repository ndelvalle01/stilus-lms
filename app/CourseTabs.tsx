"use client";

import { useState } from "react";
import type { Theme } from "@/lib/units";

type Chapter = {
  id: number;
  position: number;
  title: string;
  lessons: { id: number; title: string }[];
  exams: { id: number; title: string }[];
};
export type Tab = { key: string; label: string; blurb: string; theme: Theme; chapters: Chapter[] };

import { THEMES } from "./themes";

export default function CourseTabs({ tabs }: { tabs: Tab[] }) {
  const [activeKey, setActiveKey] = useState(tabs[0]?.key);
  const active = tabs.find((t) => t.key === activeKey) ?? tabs[0];
  if (!active) return <p>No chapters imported yet.</p>;
  const theme = THEMES[active.theme];

  return (
    <>
      <div role="tablist" aria-label="Course sections" className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const selected = t.key === active.key;
          const first = t.chapters[0].position;
          const last = t.chapters[t.chapters.length - 1].position;
          return (
            <button
              key={t.key}
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={selected}
              aria-controls={`panel-${t.key}`}
              onClick={() => setActiveKey(t.key)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                selected
                  ? THEMES[t.theme].active
                  : "border-slate-300 hover:bg-slate-500/10 dark:border-slate-700"
              }`}
            >
              {t.label}
              <span className="ml-2 text-xs font-normal opacity-75">
                Ch {first}–{last}
              </span>
            </button>
          );
        })}
      </div>

      <section role="tabpanel" id={`panel-${active.key}`} aria-labelledby={`tab-${active.key}`} className="mt-6">
        {active.blurb && <p className="text-lg">{active.blurb}</p>}

        <div className="mt-6 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {active.chapters.map((c) => (
            <article
              key={c.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className={`h-1.5 ${theme.bar}`} />
              <div className="p-4">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>
                  Chapter {c.position}
                </span>
                <h3 className="mt-2 font-semibold leading-snug">{c.title}</h3>

                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer">{c.lessons.length} lessons</summary>
                  <ul className="mt-2 space-y-1">
                    {c.lessons.map((l) => (
                      <li key={l.id}>
                        <a className="underline-offset-2 hover:underline" href={`/lessons/${l.id}`}>
                          {l.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>

                {c.exams.map((e) => (
                  <a
                    key={e.id}
                    href={`/exams/${e.id}`}
                    title={e.title}
                    className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-semibold ${theme.exam}`}
                  >
                    Take the exam →
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
