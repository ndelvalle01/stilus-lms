import { partWords } from "@/lib/parts";
import SourceCredit from "@/app/SourceCredit";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCourse } from "@/lib/access";
import { can } from "@/lib/entitlements";
import { reviewHref } from "@/lib/review";
import {
  KINDS,
  KIND_LABEL,
  MAX_AUTHOR,
  MAX_DETAILS,
  MAX_NOTE,
  MAX_TITLE,
  MAX_URL,
  asKind,
  bookReferences,
  lessonCitation,
  referencesHref,
} from "@/lib/references";
import Banner, { chapterFrame } from "@/app/Banner";
import { LessonSkeleton } from "@/app/Skeletons";
import { addReference, removeReference, updateReference } from "./actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string; edit?: string }> };
type Added = { id: number; kind: string; title: string; author: string; details: string; url: string; note: string };

const LABEL = "text-xs font-bold uppercase tracking-widest text-muted";

// The boxes shared by "Add a reference" and "Edit".
function Fields({ r }: { r?: Added }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="block text-sm">
          Kind
          <select name="kind" defaultValue={r ? asKind(r.kind) : "BOOK"} className="ui-input mt-1">
            {KINDS.map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Title
          <input name="title" required maxLength={MAX_TITLE} defaultValue={r?.title} className="ui-input mt-1" />
        </label>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Author <span className="text-muted">(optional)</span>
          <input name="author" maxLength={MAX_AUTHOR} defaultValue={r?.author} className="ui-input mt-1" />
        </label>
        <label className="block text-sm">
          Publisher, journal, year <span className="text-muted">(optional)</span>
          <input name="details" maxLength={MAX_DETAILS} defaultValue={r?.details} className="ui-input mt-1" />
        </label>
      </div>
      <label className="mt-3 block text-sm">
        Link <span className="text-muted">(optional)</span>
        <input name="url" type="url" maxLength={MAX_URL} placeholder="https://" defaultValue={r?.url} className="ui-input mt-1" />
      </label>
      <label className="mt-3 block text-sm">
        Why it is worth reading <span className="text-muted">(optional)</span>
        <textarea name="note" rows={2} maxLength={MAX_NOTE} defaultValue={r?.note} className="ui-input mt-1" />
      </label>
    </>
  );
}

// One lesson's reference page: what teachers added, what the book cites and
// recommends, the outside links in its text, and how to cite the lesson itself.
async function References({ params, searchParams }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const found = await prisma.lesson.findUnique({
    where: { id },
    select: {
      id: true,
      position: true,
      title: true,
      sourceUrl: true,
      content: true,
      module: {
        select: {
          position: true,
          title: true,
          lessons: { orderBy: { position: "asc" }, select: { id: true, position: true, title: true } },
          course: { select: { id: true, slug: true, title: true, sourceBook: true, license: true, attributionUrl: true, publisher: true } },
        },
      },
    },
  });
  if (!found) notFound();
  const course = found.module.course;
  const me = await requireCourse(course.id);
  // Added references belong to an organization. They are asked for on their
  // own, so that each organization sees only the ones its teachers added.
  const [references, counts] = await Promise.all([
    prisma.lessonReference.findMany({
      where: { lessonId: id },
      orderBy: { createdAt: "asc" },
      select: { id: true, kind: true, title: true, author: true, details: true, url: true, note: true, createdBy: { select: { name: true } } },
    }),
    prisma.lessonReference.groupBy({ by: ["lessonId"], where: { lessonId: { in: found.module.lessons.map((l) => l.id) } }, _count: { _all: true } }),
  ]);
  const added = new Map(counts.map((c) => [c.lessonId, c._count._all]));
  const lesson = { ...found, references };
  const chapter = { ...found.module, lessons: found.module.lessons.map((l) => ({ ...l, _count: { references: added.get(l.id) ?? 0 } })) };
  const [mayAdd, mayEdit, mayRemove] = await Promise.all([
    can(me, "reference", "create"),
    can(me, "reference", "update"),
    can(me, "reference", "delete"),
  ]);
  const { ok, error, edit } = await searchParams;
  const editing = mayEdit ? Number(edit) : NaN;

  const book = bookReferences(lesson.content);
  const cite = lessonCitation(lesson, chapter, course);
  const here = referencesHref(lesson.id);
  const { theme, crumbs } = chapterFrame(course, chapter);
  const tabs = [
    { label: "← Back to the lesson", href: `/lessons/${lesson.id}` },
    { label: `${partWords(course.slug).One} review`, href: reviewHref(course.slug, chapter.position) },
    { label: "⌂ Course home", href: `/courses/${course.slug}` },
  ];
  const bookCount = book.cited.length + book.links.length + (book.further ? 1 : 0);

  return (
    <>
      <Banner
        crumbs={[...crumbs, { label: lesson.title, href: `/lessons/${lesson.id}` }]}
        title="References"
        subtitle={`${chapter.position}.${lesson.position} ${lesson.title} · sources and further reading for this lesson`}
        tabs={tabs}
        bar={theme.bar}
      />
      <div className="ui-rise mx-auto grid w-full max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[17rem_1fr]">
        <aside className="order-last space-y-4 lg:order-first lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
          <nav aria-label="References for other lessons in this chapter" className="ui-card p-4">
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${theme.badge}`}>{partWords(course.slug).One} {chapter.position}</span>
            <p className="mt-2 font-semibold leading-snug">{chapter.title}</p>
            <p className="mt-1 text-xs text-muted">References, lesson by lesson</p>
            <ol className="mt-3 space-y-1 text-sm">
              {chapter.lessons.map((l) => {
                const label = (
                  <>
                    <span className="tabular-nums text-muted">{chapter.position}.{l.position}</span> {l.title}
                    {l._count.references > 0 && <span className="text-muted"> · {l._count.references} added</span>}
                  </>
                );
                return (
                  <li key={l.id}>
                    {l.id === lesson.id ? (
                      <span aria-current="page" className={`ui-nav-item font-semibold ${theme.badge}`}>{label}</span>
                    ) : (
                      <a className="ui-nav-item" href={referencesHref(l.id)}>{label}</a>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </aside>

        <main className="min-w-0 space-y-6">
          {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
          {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

          <section id="added" aria-labelledby="added-h" className="ui-card scroll-mt-6 p-6 sm:p-8">
            <h2 id="added-h" className={LABEL}>Added by your teachers</h2>
            {lesson.references.length === 0 && (
              <p className="mt-3 text-sm text-muted">
                {mayAdd ? "Nothing has been added to this lesson yet. Use the form below." : "Your teachers have not added any references to this lesson."}
              </p>
            )}
            <ul className="mt-3 space-y-4">
              {lesson.references.map((r) =>
                r.id === editing ? (
                  <li key={r.id} className="ui-editing rounded-lg p-4">
                    <form action={updateReference}>
                      <input type="hidden" name="lessonId" value={lesson.id} />
                      <input type="hidden" name="id" value={r.id} />
                      <Fields r={r} />
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button className="ui-btn">Save reference</button>
                        <a className="ui-btn-ghost" href={`${here}#added`}>Cancel</a>
                      </div>
                    </form>
                  </li>
                ) : (
                  <li key={r.id} className="ref-item">
                    <p>
                      <span className="ui-chip mr-2 text-xs">{KIND_LABEL[asKind(r.kind)]}</span>
                      {r.author && <>{r.author}. </>}
                      {r.url ? (
                        <a className="ui-link font-semibold" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                      ) : (
                        <span className="font-semibold">{r.title}</span>
                      )}
                      {r.details && <>. {r.details}</>}
                    </p>
                    {r.note && <p className="mt-1 text-sm text-muted">{r.note}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      {r.createdBy && <span>Added by {r.createdBy.name}</span>}
                      {mayEdit && <a className="ui-link" href={`${here}?edit=${r.id}#added`}>Edit</a>}
                      {mayRemove && (
                        <form action={removeReference}>
                          <input type="hidden" name="lessonId" value={lesson.id} />
                          <input type="hidden" name="id" value={r.id} />
                          <button className="ui-link">Remove</button>
                        </form>
                      )}
                    </div>
                  </li>
                )
              )}
            </ul>
            {mayAdd && (
              <details className="mt-6" open={lesson.references.length === 0}>
                <summary className="cursor-pointer text-sm font-semibold">Add a reference</summary>
                <form action={addReference} className="mt-3">
                  <input type="hidden" name="lessonId" value={lesson.id} />
                  <Fields />
                  <button className="ui-btn mt-4">Add reference</button>
                  <p className="mt-2 text-xs text-muted">Everyone assigned to {course.title} will see it on this page.</p>
                </form>
              </details>
            )}
          </section>

          {book.cited.length > 0 && (
            <section aria-labelledby="cited-h" className="ui-card p-6 sm:p-8">
              <h2 id="cited-h" className={LABEL}>Sources cited in this lesson</h2>
              <ol className="ref-list mt-3">
                {book.cited.map((html, i) => (
                  <li key={i} dangerouslySetInnerHTML={{ __html: html }} />
                ))}
              </ol>
            </section>
          )}

          {book.further && (
            <section aria-labelledby="further-h" className="ui-card p-6 sm:p-8">
              <h2 id="further-h" className={LABEL}>Further exploration, from the book</h2>
              <div className="lesson ref-further" dangerouslySetInnerHTML={{ __html: book.further }} />
            </section>
          )}

          {book.links.length > 0 && (
            <section aria-labelledby="links-h" className="ui-card p-6 sm:p-8">
              <h2 id="links-h" className={LABEL}>Web links in this lesson</h2>
              <ul className="ref-list mt-3">
                {book.links.map((l) => (
                  <li key={l.href}>
                    <a className="ui-link" href={l.href} target="_blank" rel="noopener noreferrer">{l.label || l.href}</a>
                    {l.label && <span className="ref-url"> {l.href}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {bookCount === 0 && (
            <p className="ui-card p-6 text-sm text-muted">
              The book cites no outside sources in this lesson and gives it no reading list.
            </p>
          )}

          <section aria-labelledby="cite-h" className="ui-card p-6 sm:p-8">
            <h2 id="cite-h" className={LABEL}>Cite this lesson</h2>
            <p className="mt-3 select-all">
              {cite.text} <span className="break-all">{cite.url}</span>
            </p>
            <p className="mt-2 text-sm text-muted">
              <SourceCredit course={course} />
            </p>
          </section>
        </main>
      </div>
    </>
  );
}

export default function ReferencesPage(props: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <References {...props} />
    </Suspense>
  );
}
