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

// A lesson the learner opened recently, for the "Continue where you left off" row.
export type RecentLesson = {
  lessonId: number;
  title: string;
  course: string;
  chapter: string;
  subject: string;
  icon: string;
  page: number;
  pages: number;
  finished: boolean;
  when: string; // ISO time of the last visit
};

const MAX_LESSON_HITS = 4;

// "2 hours ago", "yesterday", "3 days ago" — from an ISO time.
function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

// What the button at the bottom of a card says and where it goes.
function action(c: LibraryCourse) {
  const home = `/courses/${c.slug}`;
  if (c.completed === null) return { label: "Open course", href: home };
  if (c.completed === 0) return { label: "Start course", href: home };
  if (c.nextLessonId === null) return { label: "Review course", href: home };
  return { label: "Continue", href: `/lessons/${c.nextLessonId}` };
}

export default function CourseLibrary(props: {
  courses: LibraryCourse[];
  subjects: string[];
  recent: RecentLesson[];
}) {
  const { courses, recent } = props;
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
    { value: courses.reduce((n, c) => n + c.chapters, 0), label: "chapters and units" },
    { value: courses.reduce((n, c) => n + c.lessons.length, 0), label: "lessons" },
  ];

  return (
    <>
      <header className="ui-hero">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <p className="ui-eyebrow">Built on OpenStax textbooks and the King James Bible</p>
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

      <main className="ui-rise mx-auto w-full max-w-6xl px-6 py-10">
        {recent.length > 0 && !q && subject === "All" && (
          <section aria-labelledby="continue-heading" className="mb-10">
            <h2 id="continue-heading" className="ui-label">
              Continue where you left off
            </h2>
            <ul className="mt-3 grid gap-4 lg:grid-cols-3">
              {recent.map((r) => {
                const pct = r.finished ? 100 : Math.round(((r.page - 1) / r.pages) * 100);
                const href = r.page > 1 ? `/lessons/${r.lessonId}?page=${r.page}` : `/lessons/${r.lessonId}`;
                return (
                  <li key={r.lessonId}>
                    <a
                      href={href}
                      className={`ui-card ui-resume subj-${r.subject.toLowerCase().replace(/\s+/g, "-")} flex h-full items-start gap-4 p-4`}
                    >
                      <span className="ui-icon" aria-hidden="true">{r.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs text-muted">{r.course}</span>
                        <span className="mt-0.5 block font-semibold leading-snug">{r.title}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted">{r.chapter}</span>
                        <span className="ui-progress mt-3 block" aria-hidden="true">
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <span className="mt-2 flex justify-between gap-2 text-xs text-muted">
                          <span>{r.finished ? "Completed" : `Page ${r.page} of ${r.pages}`}</span>
                          <span suppressHydrationWarning>{ago(r.when)}</span>
                        </span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {courses.length === 0 ? (
          <div className="ui-card p-8 text-center">
            <p className="font-semibold">No courses have been assigned to you yet.</p>
            <p className="mt-2 text-sm text-muted">Ask your teacher or the Admin to assign you a course.</p>
          </div>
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
                    {c.chapters} {c.slug.startsWith("kjv-") ? "units" : "chapters"} · {total} lessons · {c.exams} {c.exams === 1 ? "exam" : "exams"}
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
