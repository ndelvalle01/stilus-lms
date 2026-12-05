import { partWords } from "@/lib/parts";
import { examScope } from "@/lib/org";
import SourceCredit from "@/app/SourceCredit";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCourse } from "@/lib/access";
import { splitPages } from "@/lib/paging";
import { keyTerms } from "@/lib/keyterms";
import Banner, { chapterFrame } from "@/app/Banner";
import { LessonSkeleton } from "@/app/Skeletons";
import Exercise from "./Exercise";
import LessonSummary from "./LessonSummary";
import Outline from "./Outline";
import PageNotes from "./PageNotes";
import QuickCheck from "./QuickCheck";
import Reader from "./Reader";
import { AssignmentsCard, KeyTermsCard, StatusCard } from "./StudyPanel";
import { reviewHref } from "@/lib/review";
import { referencesHref } from "@/lib/references";
import { can } from "@/lib/entitlements";
import { ownClassrooms } from "@/lib/classrooms";
import { momentText, workLabel, workState } from "@/lib/assignments";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
};

const CARD = "ui-card";
const BTN = "ui-btn-ghost";

function Pager(props: { lessonId: number; page: number; total: number; current: string; label: string }) {
  const { lessonId, page, total, current, label } = props;
  if (total <= 1) return null;
  const href = (n: number) => (n === 1 ? `/lessons/${lessonId}` : `/lessons/${lessonId}?page=${n}`);

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 text-sm">
      {page > 1 ? (
        <a className={BTN} href={href(page - 1)}>← Previous page</a>
      ) : (
        <span className={BTN} aria-disabled="true">← Previous page</span>
      )}
      <ol className="flex flex-wrap gap-1">
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            {n === page ? (
              <span aria-current="page" className={`block rounded-md px-3 py-1 font-semibold ${current}`}>
                {n}
              </span>
            ) : (
              <a className="block rounded-md px-3 py-1 hover:bg-soft" href={href(n)} aria-label={`Page ${n}`}>
                {n}
              </a>
            )}
          </li>
        ))}
      </ol>
      {page < total ? (
        <a className={BTN} href={href(page + 1)}>Next page →</a>
      ) : (
        <span className={BTN} aria-disabled="true">Next page →</span>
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
          assessments: { where: { ...(await examScope()), kind: "EXAM", status: "PUBLISHED" }, orderBy: { id: "asc" }, select: { id: true, title: true } },
        },
      },
      assessments: {
        where: { ...(await examScope()), kind: "EXERCISE" },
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
  const w = partWords(course.slug);

  // Which page of this lesson? Anything out of range falls back to the nearest real page.
  const pages = splitPages(lesson.content);
  const requested = Number((await searchParams).page ?? 1);
  const page = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), pages.length) : 1;
  const isLastPage = page === pages.length;

  const learner = await requireCourse(lesson.module.courseId);
  const mine = learner ? { learnerId: learner.id, lessonId: lesson.id } : null;

  // Where this learner was last time, read before this visit is recorded.
  const lastVisit = mine
    ? await prisma.lessonVisit.findUnique({ where: { learnerId_lessonId: mine }, select: { page: true } })
    : null;
  const pageAsked = (await searchParams).page !== undefined;
  const resumePage =
    !pageAsked && lastVisit && lastVisit.page > 1 && lastVisit.page <= pages.length ? lastVisit.page : null;

  // Reaching the last page completes the lesson for a signed-in learner.
  let justCompleted = false;
  if (mine) {
    await prisma.lessonVisit.upsert({
      where: { learnerId_lessonId: mine },
      update: { page },
      create: { ...mine, page },
    });
    if (isLastPage) {
      // One step, so two requests finishing the lesson together cannot both add the row.
      const added = await prisma.lessonProgress.createMany({ data: [mine], skipDuplicates: true });
      justCompleted = added.count === 1;
    }
  }
  const [highlights, bookmark] = mine
    ? await Promise.all([
        prisma.highlight.findMany({
          where: { ...mine, page },
          orderBy: { startOffset: "asc" },
          select: { id: true, startOffset: true, endOffset: true, quote: true, note: true },
        }),
        prisma.bookmark.findUnique({
          where: { learnerId_lessonId_page: { ...mine, page } },
          select: { id: true },
        }),
      ])
    : [[], null];
  // For the study panel: this page's note, practice results here, and exam scores for the chapter.
  const pageNote = mine
    ? await prisma.pageNote.findUnique({
        where: { learnerId_lessonId_page: { ...mine, page } },
        select: { body: true },
      })
    : null;
  const practice =
    learner && lesson.assessments.length > 0
      ? await prisma.exerciseResult.findMany({
          where: { learnerId: learner.id, assessmentId: { in: lesson.assessments.map((a) => a.id) } },
          select: { bestScore: true, completions: true },
        })
      : [];
  const examAttempts =
    learner && chapter.assessments.length > 0
      ? await prisma.attempt.findMany({
          where: {
            learnerId: learner.id,
            assessmentId: { in: chapter.assessments.map((e) => e.id) },
            submittedAt: { not: null },
          },
          select: { score: true },
        })
      : [];
  // Written work set from this lesson: a student's own, and for a teacher the
  // open classrooms of this course they could set a new one in.
  const now = new Date();
  const [assigned, teaching] = learner
    ? await Promise.all([
        prisma.assignmentWork.findMany({
          where: {
            learnerId: learner.id,
            assignment: { lessonId: lesson.id, opensAt: { lte: now }, classroom: { students: { some: { learnerId: learner.id } } } },
          },
          orderBy: { assignment: { dueAt: "asc" } },
          select: { submittedAt: true, score: true, assignment: { select: { id: true, title: true, opensAt: true, dueAt: true } } },
        }),
        (await can(learner, "classroom", "update"))
          ? prisma.classroom.findMany({
              where: { ...ownClassrooms(learner), courseId: lesson.module.courseId, status: "OPEN" },
              orderBy: { startDate: "desc" },
              take: 5,
              select: { id: true, name: true },
            })
          : [],
      ])
    : [[], []];
  const myAssignments = assigned.map(({ assignment: a, ...w }) => ({
    id: a.id,
    title: a.title,
    due: momentText(a.dueAt),
    status: workLabel(a, w, now),
    state: workState(a, w, now),
  }));

  const completed = learner
    ? await prisma.lessonProgress.findMany({
        where: { learnerId: learner.id, lessonId: { in: chapter.lessons.map((l) => l.id) } },
        select: { lessonId: true },
      })
    : [];
  const done = new Set(completed.map((p) => p.lessonId));

  // Every lesson in reading order, so Previous/Next can cross chapter boundaries.
  const all = await prisma.lesson.findMany({
    where: { module: { courseId: course.id } },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { id: true, title: true },
  });
  const index = all.findIndex((l) => l.id === lesson.id);
  const prev = all[index - 1];
  const next = all[index + 1];

  const { theme, crumbs } = chapterFrame(course, chapter);
  const tabs = [
    { label: "⌂ Course home", href: `/courses/${course.slug}` },
    ...(prev ? [{ label: "← Previous lesson", href: `/lessons/${prev.id}`, title: prev.title }] : []),
    ...(next ? [{ label: "Next lesson →", href: `/lessons/${next.id}`, title: next.title }] : []),
    { label: `${w.One} review`, href: reviewHref(course.slug, chapter.position) },
    { label: "References", href: referencesHref(lesson.id) },
  ];
  const position = `Lesson ${lesson.position} of ${chapter.lessons.length}`;

  // Where the arrow keys go: the neighbouring page, or the neighbouring lesson at either end.
  const pageHref = (n: number) => (n === 1 ? `/lessons/${lesson.id}` : `/lessons/${lesson.id}?page=${n}`);
  const prevHref = page > 1 ? pageHref(page - 1) : prev ? `/lessons/${prev.id}` : null;
  const nextHref = page < pages.length ? pageHref(page + 1) : next ? `/lessons/${next.id}` : null;

  // The study panel's "Your progress" rows.
  const lastPageHref = pageHref(pages.length);
  const chapterDone = chapter.lessons.filter((l) => done.has(l.id)).length;
  const bestPractice = practice.length > 0 ? Math.round(Math.max(...practice.map((p) => p.bestScore))) : null;
  const examScores = examAttempts.map((a) => a.score ?? 0);
  const exam = chapter.assessments[0];
  const statusRows = [
    {
      label: "This lesson",
      value: done.has(lesson.id) ? "Completed ✓" : `Page ${page} of ${pages.length}`,
      percent: done.has(lesson.id) ? 100 : Math.round(((page - 1) / pages.length) * 100),
    },
    {
      label: `${w.One} ${chapter.position}`,
      value: `${chapterDone} of ${chapter.lessons.length} lessons`,
      percent: Math.round((chapterDone / chapter.lessons.length) * 100),
    },
    ...(lesson.assessments.length > 0
      ? [
          {
            label: "Practice set",
            value: bestPractice === null ? "Not tried yet" : `Best ${bestPractice}%`,
            href: `${lastPageHref}#practice`,
            link: bestPractice === null ? "Try it" : "Practice again",
          },
        ]
      : []),
    exam
      ? {
          label: `${w.One} exam`,
          value: examScores.length === 0 ? "Not taken yet" : `Best ${Math.round(Math.max(...examScores))}%`,
          href: `/exams/${exam.id}`,
          link: examScores.length === 0 ? "Take the exam" : "Retake the exam",
        }
      : { label: `${w.One} exam`, value: "Not available yet" },
  ];
  const nextUp =
    page < pages.length
      ? { label: `Page ${page + 1} of this lesson`, href: pageHref(page + 1) }
      : next
        ? { label: next.title, href: `/lessons/${next.id}` }
        : null;
  const terms = keyTerms(lesson.content);
  const checkQuestions = lesson.assessments.flatMap((a) =>
    a.questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      explanation: q.explanation,
      choices: q.choices.map((c) => ({ id: c.id, text: c.text, isCorrect: c.isCorrect })),
    }))
  );
  const savedHighlights = highlights.map((h) => ({
    id: h.id,
    start: h.startOffset,
    end: h.endOffset,
    quote: h.quote,
    note: h.note,
  }));

  return (
    <>
      <Banner
        crumbs={crumbs}
        title={lesson.title}
        subtitle={pages.length > 1 ? `${position} · Page ${page} of ${pages.length}` : position}
        tabs={tabs}
        bar={theme.bar}
      />

      <div className="lesson-layout ui-rise mx-auto grid w-full max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[17rem_1fr]">
        <aside className="lesson-aside order-last space-y-4 lg:order-first lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
          <nav aria-label={`Lessons in this ${w.one}`} className={`${CARD} p-4`}>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>
              {w.One} {chapter.position}
            </span>
            <p className="mt-2 font-semibold leading-snug">{chapter.title}</p>
            <ol className="mt-3 space-y-1 text-sm">
              {chapter.lessons.map((l) => {
                const mark = done.has(l.id) && (
                  <span className="mr-1 text-ok" title="Completed" aria-label="Completed">✓</span>
                );
                return (
                  <li key={l.id}>
                    {l.id === lesson.id ? (
                      <span aria-current="page" className={`ui-nav-item font-semibold ${theme.badge}`}>
                        {mark}
                        {l.title}
                      </span>
                    ) : (
                      <a className="ui-nav-item" href={`/lessons/${l.id}`}>
                        {mark}
                        {l.title}
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
            <a className="ui-nav-item mt-2 text-sm font-semibold" href={reviewHref(course.slug, chapter.position)}>
              {w.One} review →
            </a>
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
          <Outline key={page} cardClass={CARD} badge={theme.badge} />
        </aside>

        <main className="min-w-0">
          <Pager lessonId={lesson.id} page={page} total={pages.length} current={theme.badge} label="Pages, top" />

          {resumePage && (
            <p className="ui-card mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <span>Last time you were on page {resumePage} of this lesson.</span>
              <a className="ui-link" href={pageHref(resumePage)}>
                Resume on page {resumePage} →
              </a>
            </p>
          )}

          <Reader
            key={`${lesson.id}-${page}`}
            lessonId={lesson.id}
            page={page}
            html={pages[page - 1]}
            cardClass={`lesson ${CARD} p-6 sm:p-10 ${pages.length > 1 ? "mb-4" : ""}`}
            prevHref={prevHref}
            nextHref={nextHref}
            highlights={savedHighlights}
            bookmarked={bookmark !== null}
            signedIn={learner !== null}
            justCompleted={justCompleted}
          />

          <Pager lessonId={lesson.id} page={page} total={pages.length} current={theme.badge} label="Pages, bottom" />

          {isLastPage &&
            lesson.assessments.map((a) => (
              <div key={a.id} id="practice" className={`${CARD} mt-8 scroll-mt-6 p-6 sm:p-10`}>
                <Exercise
                  assessmentId={a.id}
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
                <a className={`${CARD} block p-4`} href={`/lessons/${prev.id}`}>
                  <span className="text-xs text-muted">← Previous lesson</span>
                  <span className="block font-semibold">{prev.title}</span>
                </a>
              ) : (
                <span />
              )}
              {next && (
                <a className={`${CARD} block p-4 sm:text-right`} href={`/lessons/${next.id}`}>
                  <span className="text-xs text-muted">Next lesson →</span>
                  <span className="block font-semibold">{next.title}</span>
                </a>
              )}
            </nav>
          )}

          <footer className="mt-10 border-t border-line pt-4 text-xs text-muted">
            <SourceCredit course={course} converted />
          </footer>
        </main>

        <aside aria-label="Study panel" className="lesson-rail space-y-4">
          <StatusCard badge={theme.badge} signedIn={learner !== null} rows={statusRows} next={nextUp} />
          {!isLastPage && checkQuestions.length > 0 && (
            <QuickCheck
              key={`check-${lesson.id}-${page}`}
              questions={checkQuestions}
              start={page - 1}
              badge={theme.badge}
              setHref={`${lastPageHref}#practice`}
            />
          )}
          {learner && (
            <PageNotes
              key={`notes-${lesson.id}-${page}`}
              lessonId={lesson.id}
              page={page}
              highlights={savedHighlights}
              note={pageNote?.body ?? ""}
              badge={theme.badge}
            />
          )}
          {learner && <AssignmentsCard badge={theme.badge} lessonId={lesson.id} mine={myAssignments} teaching={teaching} />}
          <KeyTermsCard terms={terms} badge={theme.badge} />
        </aside>
      </div>
    </>
  );
}

export default function Page({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <LessonView params={params} searchParams={searchParams} />
    </Suspense>
  );
}
