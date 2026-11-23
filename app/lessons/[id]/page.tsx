import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { unitFor } from "@/lib/units";
import { splitPages } from "@/lib/paging";
import { THEMES } from "@/app/themes";
import Exercise from "./Exercise";
import LessonSummary from "./LessonSummary";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
};

const CARD =
  "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";
const TAB = "rounded-t-lg bg-white/15 px-4 py-2 hover:bg-white/30";
const BTN = "rounded-full border border-slate-300 px-3 py-1 dark:border-slate-700";

function Pager(props: { lessonId: number; page: number; total: number; current: string; label: string }) {
  const { lessonId, page, total, current, label } = props;
  if (total <= 1) return null;
  const href = (n: number) => (n === 1 ? `/lessons/${lessonId}` : `/lessons/${lessonId}?page=${n}`);

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 text-sm">
      {page > 1 ? (
        <a className={`${BTN} hover:bg-slate-500/10`} href={href(page - 1)}>← Previous page</a>
      ) : (
        <span className={`${BTN} opacity-40`} aria-disabled="true">← Previous page</span>
      )}
      <ol className="flex flex-wrap gap-1">
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            {n === page ? (
              <span aria-current="page" className={`block rounded-md px-3 py-1 font-semibold ${current}`}>
                {n}
              </span>
            ) : (
              <a className="block rounded-md px-3 py-1 hover:bg-slate-500/10" href={href(n)} aria-label={`Page ${n}`}>
                {n}
              </a>
            )}
          </li>
        ))}
      </ol>
      {page < total ? (
        <a className={`${BTN} hover:bg-slate-500/10`} href={href(page + 1)}>Next page →</a>
      ) : (
        <span className={`${BTN} opacity-40`} aria-disabled="true">Next page →</span>
      )}
    </nav>
  );
}

async function LessonView({ params, searchParams }: Props) {
  const { id } = await params;
  const lessonId = Number(id);
  if (!Number.isInteger(lessonId)) notFound();

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      module: {
        include: {
          course: true,
          lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } },
          assessments: { where: { kind: "EXAM" }, select: { id: true, title: true } },
        },
      },
      assessments: {
        where: { kind: "EXERCISE" },
        include: {
          questions: {
            orderBy: { position: "asc" },
            include: { choices: { orderBy: { position: "asc" } } },
          },
        },
      },
    },
  });
  if (!lesson) notFound();
  const chapter = lesson.module;
  const course = chapter.course;

  // Which page of this lesson? Anything out of range falls back to the nearest real page.
  const pages = splitPages(lesson.content);
  const requested = Number((await searchParams).page ?? 1);
  const page = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), pages.length) : 1;
  const isLastPage = page === pages.length;

  // Every lesson in reading order, so Previous/Next can cross chapter boundaries.
  const all = await prisma.lesson.findMany({
    where: { module: { courseId: course.id } },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { id: true, title: true },
  });
  const index = all.findIndex((l) => l.id === lesson.id);
  const prev = all[index - 1];
  const next = all[index + 1];

  const unit = unitFor(course.slug, chapter.position);
  const theme = THEMES[unit?.theme ?? "violet"];

  return (
    <>
      <header
        className="text-white"
        style={{ backgroundImage: "linear-gradient(135deg, #312e81, #7e22ce 55%, #c026d3)" }}
      >
        <div className="mx-auto max-w-6xl px-6 pt-8">
          <nav aria-label="Breadcrumb" className="text-sm opacity-90">
            <a className="underline-offset-2 hover:underline" href="/">{course.title}</a>
            <span aria-hidden="true"> › </span>
            {unit && (
              <>
                {unit.label}
                <span aria-hidden="true"> › </span>
              </>
            )}
            Chapter {chapter.position}: {chapter.title}
          </nav>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{lesson.title}</h1>
          <p className="mt-2 text-sm opacity-90">
            Lesson {lesson.position} of {chapter.lessons.length}
            {pages.length > 1 && ` · Page ${page} of ${pages.length}`}
          </p>
        </div>

        <nav
          aria-label="Lesson navigation"
          className="mx-auto mt-6 flex max-w-6xl flex-wrap gap-1 px-6 text-sm font-semibold"
        >
          <a className={TAB} href="/">⌂ Course home</a>
          {prev && (
            <a className={TAB} href={`/lessons/${prev.id}`} title={prev.title}>← Previous lesson</a>
          )}
          {next && (
            <a className={TAB} href={`/lessons/${next.id}`} title={next.title}>Next lesson →</a>
          )}
        </nav>
        <div className={`h-1.5 ${theme.bar}`} />
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[17rem_1fr]">
        <aside className="order-last space-y-4 lg:order-first lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
          <nav aria-label="Lessons in this chapter" className={`${CARD} p-4`}>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>
              Chapter {chapter.position}
            </span>
            <p className="mt-2 font-semibold leading-snug">{chapter.title}</p>
            <ol className="mt-3 space-y-1 text-sm">
              {chapter.lessons.map((l) => (
                <li key={l.id}>
                  {l.id === lesson.id ? (
                    <span aria-current="page" className={`block rounded-md px-2 py-1 font-semibold ${theme.badge}`}>
                      {l.title}
                    </span>
                  ) : (
                    <a className="block rounded-md px-2 py-1 hover:bg-slate-500/10" href={`/lessons/${l.id}`}>
                      {l.title}
                    </a>
                  )}
                </li>
              ))}
            </ol>
            {chapter.assessments.map((e) => (
              <a
                key={e.id}
                href={`/exams/${e.id}`}
                title={e.title}
                className={`mt-4 inline-block rounded-full px-3 py-1 text-xs font-semibold ${theme.exam}`}
              >
                Take the exam →
              </a>
            ))}
          </nav>
          <LessonSummary summary={lesson.summary} pages={pages.length} badge={theme.badge} />
        </aside>

        <main className="min-w-0">
          <Pager lessonId={lesson.id} page={page} total={pages.length} current={theme.badge} label="Pages, top" />

          <article
            className={`lesson ${CARD} p-6 sm:p-10 ${pages.length > 1 ? "my-4" : ""}`}
            dangerouslySetInnerHTML={{ __html: pages[page - 1] }}
          />

          <Pager lessonId={lesson.id} page={page} total={pages.length} current={theme.badge} label="Pages, bottom" />

          {isLastPage &&
            lesson.assessments.map((a) => (
              <div key={a.id} className={`${CARD} mt-8 p-6 sm:p-10`}>
                <Exercise
                  title={a.title}
                  questions={a.questions.map((q) => ({
                    id: q.id,
                    prompt: q.prompt,
                    explanation: q.explanation,
                    choices: q.choices.map((c) => ({ id: c.id, text: c.text, isCorrect: c.isCorrect })),
                  }))}
                />
              </div>
            ))}

          {isLastPage && (
            <nav aria-label="Previous and next lesson" className="mt-8 grid gap-4 sm:grid-cols-2">
              {prev ? (
                <a className={`${CARD} block p-4 hover:bg-slate-500/10`} href={`/lessons/${prev.id}`}>
                  <span className="text-xs">← Previous lesson</span>
                  <span className="block font-semibold">{prev.title}</span>
                </a>
              ) : (
                <span />
              )}
              {next && (
                <a className={`${CARD} block p-4 hover:bg-slate-500/10 sm:text-right`} href={`/lessons/${next.id}`}>
                  <span className="text-xs">Next lesson →</span>
                  <span className="block font-semibold">{next.title}</span>
                </a>
              )}
            </nav>
          )}

          <footer className="mt-10 border-t pt-4 text-xs">
            Adapted from {course.sourceBook} by OpenStax, licensed under {course.license}. Converted
            to HTML for this site. Access for free at{" "}
            <a className="underline" href={course.attributionUrl}>{course.attributionUrl}</a>
          </footer>
        </main>
      </div>
    </>
  );
}

export default function Page({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="p-8">Loading lesson…</p>}>
      <LessonView params={params} searchParams={searchParams} />
    </Suspense>
  );
}
