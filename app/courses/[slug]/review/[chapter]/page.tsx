import { partWords } from "@/lib/parts";
import { examScope } from "@/lib/org";
import { fromOpenStax } from "@/lib/source";
import SourceCredit from "@/app/SourceCredit";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCourse } from "@/lib/access";
import { keyTerms } from "@/lib/keyterms";
import { REVIEW_PAGE, reviewHref, reviewParts } from "@/lib/review";
import { referencesHref } from "@/lib/references";
import Banner, { chapterFrame } from "@/app/Banner";
import { LessonSkeleton } from "@/app/Skeletons";
import ReviewText from "./ReviewText";

type Props = { params: Promise<{ slug: string; chapter: string }> };
type Stored = { source?: string; lead?: string; points?: string[] } | null;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// What one lesson contributes to the review, as one block of HTML: the book's
// summary and key equations, then its key terms. A lesson the book gives no
// summary falls back to the short summary made when the lesson was imported.
function reviewHtml(content: string, summary: Stored) {
  const parts = reviewParts(content).map((p) => `<h3>${p.label}</h3>${p.html}`);
  if (parts.length === 0 && summary && (summary.lead || summary.points?.length)) {
    const points = (summary.points ?? []).map((p) => `<li>${escape(p)}</li>`).join("");
    parts.push(
      `<h3>${summary.source === "extract" ? "At a glance" : "Learning objectives"}</h3>` +
        (summary.lead ? `<p>${escape(summary.lead)}</p>` : "") +
        (points ? `<ul>${points}</ul>` : "")
    );
  }
  const terms = keyTerms(content);
  if (terms.length > 0)
    parts.push(`<h3>Key terms</h3><dl class="review-terms">${terms.map((t) => `<dt>${t.term}</dt><dd>${t.meaning}</dd>`).join("")}</dl>`);
  return parts.join("\n");
}

// The Chapter Review page: one place to look back over a whole chapter before its exam.
async function Review({ params }: Props) {
  const { slug, chapter: chapterParam } = await params;
  const position = Number(chapterParam);
  if (!Number.isInteger(position) || position < 1) notFound();
  const course = await prisma.course.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, sourceBook: true, license: true, attributionUrl: true, publisher: true } });
  if (!course) notFound();
  const me = await requireCourse(course.id);

  const w = partWords(slug);
  const [chapter, last] = await Promise.all([
    prisma.module.findUnique({
      where: { courseId_position: { courseId: course.id, position } },
      select: {
        id: true,
        position: true,
        title: true,
        lessons: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            position: true,
            title: true,
            content: true,
            summary: true,
            assessments: { where: { ...(await examScope()), kind: "EXERCISE", status: "PUBLISHED" }, select: { id: true }, take: 1 },
          },
        },
        assessments: { where: { ...(await examScope()), kind: "EXAM", status: "PUBLISHED" }, orderBy: { id: "asc" }, select: { id: true, title: true } },
      },
    }),
    prisma.module.aggregate({ where: { courseId: course.id }, _max: { position: true } }),
  ]);
  if (!chapter) notFound();

  const saved = await prisma.highlight.findMany({
    where: { learnerId: me.id, page: REVIEW_PAGE, lessonId: { in: chapter.lessons.map((l) => l.id) } },
    orderBy: { startOffset: "asc" },
    select: { id: true, lessonId: true, startOffset: true, endOffset: true, quote: true, note: true },
  });
  const blocks = chapter.lessons
    .map((l) => ({
      id: l.id,
      number: `${chapter.position}.${l.position}`,
      title: l.title,
      html: reviewHtml(l.content, l.summary as Stored),
      practice: l.assessments.length > 0,
      highlights: saved.filter((h) => h.lessonId === l.id).map((h) => ({ id: h.id, start: h.startOffset, end: h.endOffset, quote: h.quote, note: h.note })),
    }))
    .filter((b) => b.html);

  const { theme, crumbs } = chapterFrame(course, chapter);
  const lastChapter = last._max.position ?? position;
  const tabs = [
    { label: "⌂ Course home", href: `/courses/${course.slug}` },
    ...(position > 1 ? [{ label: `← Previous ${w.one} review`, href: reviewHref(course.slug, position - 1) }] : []),
    ...(position < lastChapter ? [{ label: `Next ${w.one} review →`, href: reviewHref(course.slug, position + 1) }] : []),
    { label: "Student Notes", href: "/notes" },
  ];

  return (
    <>
      <Banner
        crumbs={crumbs}
        title={`${w.One} ${chapter.position} review`}
        subtitle={`${chapter.title} · ${chapter.lessons.length} ${chapter.lessons.length === 1 ? "lesson" : "lessons"} · select any text to highlight it and save it to your Student Notes`}
        tabs={tabs}
        bar={theme.bar}
      />
      <div className="ui-rise mx-auto grid w-full max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[17rem_1fr]">
        <aside className="order-last space-y-4 lg:order-first lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
          <nav aria-label="Lessons in this review" className="ui-card p-4">
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>{w.One} {chapter.position}</span>
            <p className="mt-2 font-semibold leading-snug">{chapter.title}</p>
            <ol className="mt-3 space-y-1 text-sm">
              {blocks.map((b) => (
                <li key={b.id}>
                  <a className="ui-nav-item" href={`#lesson-${b.id}`}>
                    <span className="tabular-nums text-muted">{b.number}</span> {b.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <section aria-label="Check yourself" className="ui-card p-4">
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>Check yourself</span>
            <p className="mt-2 text-sm text-muted">
              {chapter.assessments.length > 0
                ? `When the review feels familiar, take the ${w.one} exam.`
                : fromOpenStax(course)
                  ? "This chapter has no exam yet. The practice questions are on each lesson's last page."
                  : `This ${w.one} has no exam yet.`}
            </p>
            {chapter.assessments.map((e) => (
              <a key={e.id} href={`/exams/${e.id}`} title={e.title} className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-semibold ${theme.exam}`}>
                Take the exam →
              </a>
            ))}
          </section>
        </aside>

        <main className="min-w-0 space-y-6">
          {blocks.length === 0 && (
            <p className="ui-card p-6 text-sm text-muted">
              {fromOpenStax(course)
                ? "The book gives this chapter no summaries or key terms, so there is nothing to review here. Open the lessons from the course page."
                : "No study material has been written for this unit yet, so there is nothing to review here. Open the lessons from the course page."}
            </p>
          )}
          {blocks.map((b) => (
            <article key={b.id} id={`lesson-${b.id}`} className="ui-card scroll-mt-6 p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-xl font-bold">
                  <span className="tabular-nums text-muted">{b.number}</span> {b.title}
                </h2>
                <span className="flex flex-wrap gap-x-4 text-sm">
                  <a className="ui-link" href={`/lessons/${b.id}`}>Open the lesson →</a>
                  <a className="ui-link" href={referencesHref(b.id)}>References →</a>
                  {b.practice && <a className="ui-link" href={`/lessons/${b.id}?page=999#practice`}>Practice →</a>}
                </span>
              </div>
              <ReviewText key={b.id} lessonId={b.id} html={b.html} highlights={b.highlights} />
            </article>
          ))}
          <footer className="text-sm text-muted">
            <SourceCredit course={course} converted />
          </footer>
        </main>
      </div>
    </>
  );
}

export default function ReviewPage(props: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <Review {...props} />
    </Suspense>
  );
}
