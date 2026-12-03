import { partWords } from "@/lib/parts";
import { Suspense } from "react";
import { requireLearner } from "@/lib/auth";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { notesFor } from "./data";
import { NoteEditor, RemoveBookmark, RemovePageNote } from "./NoteTools";
import { REVIEW_PAGE, reviewHref } from "@/lib/review";

const HOME = [{ label: "⌂ Course Library", href: "/" }];
const CRUMBS = [{ label: "Stilus LMS", href: "/" }];
const pageHref = (lessonId: number, page: number) =>
  page > 1 ? `/lessons/${lessonId}?page=${page}` : `/lessons/${lessonId}`;
// A highlight made on a chapter review links back to that lesson's part of the review.
const fromReview = (page: number) => page === REVIEW_PAGE;

async function Notes() {
  const learner = await requireLearner();
  if (!learner) {
    return (
      <>
        <Banner crumbs={CRUMBS} title="Student Notes" tabs={HOME} bar="ui-accent-bar" />
        <div className="mx-auto w-full max-w-6xl px-6 py-8">
          <main className="ui-card max-w-md p-6 sm:p-8">
            <p>Sign in to see your highlights, notes and bookmarks.</p>
            <a className="ui-btn mt-4" href="/login">
              Sign in
            </a>
          </main>
        </div>
      </>
    );
  }

  const courses = await notesFor(learner.id);
  const total = (pick: "highlights" | "bookmarks" | "pageNotes") =>
    courses.reduce((n, c) => n + c.lessons.reduce((m, l) => m + l[pick].length, 0), 0);
  const highlights = total("highlights");
  const bookmarks = total("bookmarks");
  const pageNotes = total("pageNotes");

  return (
    <>
      <Banner
        crumbs={CRUMBS}
        title="Student Notes"
        subtitle={`${highlights} ${highlights === 1 ? "highlight" : "highlights"} · ${pageNotes} ${
          pageNotes === 1 ? "page note" : "page notes"
        } · ${bookmarks} ${bookmarks === 1 ? "bookmark" : "bookmarks"} across ${courses.length} ${courses.length === 1 ? "course" : "courses"}`}
        tabs={HOME}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl px-6 py-8">
        {courses.length === 0 ? (
          <div className="ui-card p-8">
            <p className="font-semibold">Nothing saved yet.</p>
            <p className="mt-2 text-sm text-muted">
              Open any lesson and select some text to highlight it or add a note, or use the Bookmark button
              above the lesson to mark a page. Everything you save appears here.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Markdown files open directly in Obsidian.</p>
              <a className="ui-btn text-sm" href="/notes/export">
                Export all as Markdown
              </a>
            </div>
            <div className="space-y-8">
              {courses.map((course) => (
                <section key={course.slug} aria-labelledby={`notes-${course.slug}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 id={`notes-${course.slug}`} className="text-xl font-bold">
                      <a className="underline-offset-4 hover:underline" href={`/courses/${course.slug}`}>
                        {course.title}
                      </a>
                    </h2>
                    <a className="ui-link text-sm" href={`/notes/export?course=${course.slug}`}>
                      Export this course
                    </a>
                  </div>
                  <div className="mt-3 space-y-4">
                    {course.lessons.map((lesson) => (
                      <article key={lesson.lessonId} className="ui-card p-5">
                        <p className="ui-label">{lesson.chapter}</p>
                        <h3 className="mt-1 font-semibold">
                          <a className="underline-offset-4 hover:underline" href={`/lessons/${lesson.lessonId}`}>
                            {lesson.title}
                          </a>
                        </h3>
                        {lesson.bookmarks.length > 0 && (
                          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                            {lesson.bookmarks.map((b) => (
                              <li key={b.id} className="ui-note-chip">
                                <a className="ui-link" href={pageHref(lesson.lessonId, b.page)}>
                                  ★ Page {b.page}
                                </a>
                                <RemoveBookmark id={b.id} />
                              </li>
                            ))}
                          </ul>
                        )}
                        {lesson.pageNotes.map((n) => (
                          <div key={n.id} className="ui-page-note mt-3">
                            <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                            <p className="mt-2 flex items-center gap-3 text-xs text-muted">
                              <a className="ui-link" href={pageHref(lesson.lessonId, n.page)}>
                                Page {n.page} note
                              </a>
                              <span>{n.updatedAt.toISOString().slice(0, 10)}</span>
                              <RemovePageNote id={n.id} />
                            </p>
                          </div>
                        ))}
                        <ul className="mt-3 space-y-4">
                          {lesson.highlights.map((h) => (
                            <li key={h.id}>
                              <blockquote className="ui-quote">{h.quote}</blockquote>
                              <p className="mt-1 text-xs text-muted">
                                {fromReview(h.page) ? (
                                  <a className="ui-link" href={`${reviewHref(course.slug, lesson.chapterPosition)}#lesson-${lesson.lessonId}`}>
                                    {partWords(course.slug).One} review
                                  </a>
                                ) : (
                                  <a className="ui-link" href={pageHref(lesson.lessonId, h.page)}>
                                    Page {h.page}
                                  </a>
                                )}{" "}
                                · {h.createdAt.toISOString().slice(0, 10)}
                              </p>
                              <NoteEditor key={`${h.id}-${h.note ?? ""}`} id={h.id} note={h.note} />
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}

export default function NotesPage() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Notes />
    </Suspense>
  );
}
