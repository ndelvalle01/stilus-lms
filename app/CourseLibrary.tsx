"use client";

import { useMemo, useState } from "react";

export type LibraryCourse = {
  slug: string;
  title: string;
  blurb: string;
  subject: string;
  icon: string;
  chapters: number;
  exams: number;
  lessons: { id: number; title: string }[];
  completed: number | null; // null when nobody is signed in
  nextLessonId: number | null; // the first lesson not yet finished
};

const MAX_LESSON_HITS = 4;

// What the button at the bottom of a card says and where it goes.
function action(c: LibraryCourse) {
  const home = `/courses/${c.slug}`;
  if (c.completed === null) return { label: "Open course", href: home };
  if (c.completed === 0) return { label: "Start course", href: home };
  if (c.nextLessonId === null) return { label: "Review course", href: home };
  return { label: "Continue", href: `/lessons/${c.nextLessonId}` };
}

export default function CourseLibrary(props: { courses: LibraryCourse[]; subjects: string[] }) {
  const { courses } = props;
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("All");

  // Only offer filters for subjects that have at least one course.
  const subjects = ["All", ...props.subjects.filter((s) => courses.some((c) => c.subject === s))];
  const q = query.trim().toLowerCase();

  // A course is shown when its subject matches the filter and, if something was
  // typed, the text appears in its title, description, subject, or a lesson title.
  const shown = useMemo(
    () =>
      courses
        .filter((c) => subject === "All" || c.subject === subject)
        .map((c) => {
          const hits = q ? c.lessons.filter((l) => l.title.toLowerCase().includes(q)) : [];
          const own = `${c.title} ${c.blurb} ${c.subject}`.toLowerCase().includes(q);
          return { course: c, hits, match: !q || own || hits.length > 0 };
        })
        .filter((x) => x.match),
    [courses, subject, q]
  );

  const totals = [
    { value: courses.length, label: courses.length === 1 ? "course" : "courses" },
    { value: courses.reduce((n, c) => n + c.chapters, 0), label: "chapters" },
    { value: courses.reduce((n, c) => n + c.lessons.length, 0), label: "lessons" },
  ];

  return (
    <>
      <header className="ui-hero">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <p className="ui-eyebrow">Built on OpenStax textbooks</p>
          <h1 className="ui-hero-title mt-2 text-4xl sm:text-5xl">Course Library</h1>
          <p className="ui-hero-muted mt-3 max-w-2xl text-lg">
            Read each lesson, practice with exercises, and measure your progress with chapter exams.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search courses and lessons"
              aria-label="Search courses and lessons"
              className="ui-input sm:max-w-sm"
            />
            <div role="group" aria-label="Filter by subject" className="flex flex-wrap gap-2">
              {subjects.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={subject === s}
                  onClick={() => setSubject(s)}
                  className={`ui-chip ${subject === s ? "on" : ""}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <dl className="mt-7 flex flex-wrap gap-3">
            {totals.map((t) => (
              <div key={t.label} className="ui-stat">
                <dd>{t.value}</dd>
                <dt>{t.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        {courses.length === 0 ? (
          <p>No course imported yet.</p>
        ) : shown.length === 0 ? (
          <div className="ui-card p-8 text-center">
            <p className="font-semibold">No courses or lessons match that search.</p>
            <button
              type="button"
              className="ui-btn-ghost mt-4 text-sm"
              onClick={() => {
                setQuery("");
                setSubject("All");
              }}
            >
              Clear search and filters
            </button>
          </div>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map(({ course: c, hits }) => {
              const total = c.lessons.length;
              const pct = c.completed === null || total === 0 ? 0 : Math.round((c.completed / total) * 100);
              const act = action(c);
              return (
                <li
                  key={c.slug}
                  className={`ui-card course-card subj-${c.subject.toLowerCase().replace(/\s+/g, "-")} flex flex-col p-6`}
                >
                  <div className="flex items-center gap-3">
                    <span className="ui-icon" aria-hidden="true">{c.icon}</span>
                    <span className="ui-label">{c.subject}</span>
                  </div>
                  <h2 className="mt-4 text-xl font-bold leading-snug">
                    <a className="underline-offset-4 hover:underline" href={`/courses/${c.slug}`}>
                      {c.title}
                    </a>
                  </h2>
                  <p className="mt-2 text-sm text-muted">{c.blurb}</p>
                  <p className="mt-3 text-xs text-muted">
                    {c.chapters} chapters · {total} lessons · {c.exams} {c.exams === 1 ? "exam" : "exams"}
                  </p>

                  {hits.length > 0 && (
                    <div className="mt-4 border-t border-line pt-3 text-sm">
                      <p className="ui-label">
                        {hits.length} matching {hits.length === 1 ? "lesson" : "lessons"}
                      </p>
                      <ul className="mt-1 space-y-1">
                        {hits.slice(0, MAX_LESSON_HITS).map((l) => (
                          <li key={l.id}>
                            <a className="underline-offset-2 hover:underline" href={`/lessons/${l.id}`}>
                              {l.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="mt-auto pt-5">
                    {c.completed !== null && (
                      <div className="mb-3 flex items-center gap-3 text-xs text-muted">
                        <div
                          className="ui-progress flex-1"
                          role="progressbar"
                          aria-label={`${c.title} progress`}
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span>
                          {c.completed === 0 ? "Not started" : pct === 100 ? "Completed" : `${pct}% complete`}
                        </span>
                      </div>
                    )}
                    <a className="ui-link text-sm" href={act.href}>
                      {act.label} →
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
