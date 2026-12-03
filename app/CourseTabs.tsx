"use client";

import { useEffect, useState, type ReactNode } from "react";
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

const ROADMAP = "roadmap";

// The course's sections as tabs, plus a Roadmap tab holding the critical path chart.
// reviewBase is the address chapter reviews hang from, such as "/courses/astronomy-2e/review".
// word is what the course calls its divisions: "Chapter", or "Unit" for a book of the Bible.
export default function CourseTabs({ tabs, roadmap, reviewBase, word = "Chapter" }: { tabs: Tab[]; roadmap?: ReactNode; reviewBase?: string; word?: string }) {
  const [activeKey, setActiveKey] = useState(tabs[0]?.key);

  // "#roadmap" in the address (the header's "View roadmap" link) opens the Roadmap tab.
  useEffect(() => {
    const open = () => {
      if (window.location.hash !== `#${ROADMAP}`) return;
      setActiveKey(ROADMAP);
      document.getElementById(`tab-${ROADMAP}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const showRoadmap = activeKey === ROADMAP && !!roadmap;
  const active = tabs.find((t) => t.key === activeKey) ?? tabs[0];
  if (!active) return <p>Nothing has been imported for this course yet.</p>;
  const theme = THEMES[active.theme];

  return (
    <>
      <div role="tablist" aria-label="Course sections" className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const selected = !showRoadmap && t.key === active.key;
          const first = t.chapters[0].position;
          const last = t.chapters[t.chapters.length - 1].position;
          return (
            <button
              key={t.key}
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={selected}
              aria-controls={`panel-${t.key}`}
              onClick={() => {
                setActiveKey(t.key);
                if (window.location.hash) history.replaceState(null, "", window.location.pathname);
              }}
              className={`ui-chip ${selected ? THEMES[t.theme].active : ""}`}
            >
              {t.label}
              <span className="text-xs font-normal opacity-75">
                {word === "Chapter" ? "Ch" : `${word}s`} {first}–{last}
              </span>
            </button>
          );
        })}
        {roadmap && (
          <button
            role="tab"
            id={`tab-${ROADMAP}`}
            aria-selected={showRoadmap}
            aria-controls={`panel-${ROADMAP}`}
            onClick={() => setActiveKey(ROADMAP)}
            className={`ui-chip ui-chip-roadmap ${showRoadmap ? "on" : ""}`}
          >
            Roadmap
            <span className="text-xs font-normal opacity-75">Critical path</span>
          </button>
        )}
      </div>

      {showRoadmap && (
        <section role="tabpanel" id={`panel-${ROADMAP}`} aria-labelledby={`tab-${ROADMAP}`} className="mt-6">
          {roadmap}
        </section>
      )}

      <section
        role="tabpanel"
        id={`panel-${active.key}`}
        aria-labelledby={`tab-${active.key}`}
        className="mt-6"
        hidden={showRoadmap}
      >
        {active.blurb && <p className="text-lg text-muted">{active.blurb}</p>}

        <div className="mt-6 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {active.chapters.map((c) => (
            <article
              key={c.id}
              className="ui-card overflow-hidden"
            >
              <div className={`h-1.5 ${theme.bar}`} />
              <div className="p-4">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>
                  {word} {c.position}
                </span>
                <h3 className="mt-2 font-semibold leading-snug">{c.title}</h3>

                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer">{c.lessons.length} lessons</summary>
                  <ol className="mt-2 space-y-1">
                    {c.lessons.map((l, i) => (
                      <li key={l.id} className="flex gap-2">
                        <span className="w-6 shrink-0 text-right tabular-nums text-muted">{i + 1}.</span>
                        <a className="underline-offset-2 hover:underline" href={`/lessons/${l.id}`}>
                          {l.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                </details>

                {reviewBase && (
                  <a href={`${reviewBase}/${c.position}`} className="ui-link mt-3 mr-3 inline-block text-xs font-semibold">
                    {word} review →
                  </a>
                )}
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
