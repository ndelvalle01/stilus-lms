import { partWords } from "@/lib/parts";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { reviewHref } from "@/lib/review";
import { chaptersLabel, planCourse, plansHref, timings, type PlanDoc } from "@/lib/plans";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import PrintButton from "@/app/syllabus/PrintButton";
import SourceCredit from "@/app/SourceCredit";

type Props = { params: Promise<{ slug: string; n: string }> };

function Questions({ id, title, hint, items }: { id: string; title: string; hint: string; items: string[] }) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="syllabus-h">{title}</h3>
      <p className="plan-hint">{hint}</p>
      <ol className="plan-questions">
        {items.map((q, i) => (
          <li key={i}>{q}</li>
        ))}
      </ol>
    </section>
  );
}

// One session's plan, laid out to lead from and to print.
async function Plan({ params }: Props) {
  const { slug, n } = await params;
  const { course } = await planCourse(slug);
  const position = Number(n);
  const [plan, total] = await Promise.all([
    Number.isInteger(position) ? prisma.lessonPlan.findUnique({ where: { courseId_position: { courseId: course.id, position } } }) : null,
    prisma.lessonPlan.count({ where: { courseId: course.id } }),
  ]);
  if (!plan) notFound();
  const doc = plan.plan as PlanDoc;
  const chapters = await prisma.module.findMany({
    where: { courseId: course.id, position: { gte: plan.fromChapter, lte: plan.toChapter } },
    orderBy: { position: "asc" },
    select: { position: true, title: true, lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } } },
  });
  const home = `/courses/${course.slug}`;
  const tabs = [
    { label: "← All plans", href: plansHref(course.slug) },
    ...(position > 1 ? [{ label: "← Previous session", href: plansHref(course.slug, position - 1) }] : []),
    ...(position < total ? [{ label: "Next session →", href: plansHref(course.slug, position + 1) }] : []),
    { label: "⌂ Course home", href: home },
  ];

  return (
    <>
      <Banner
        crumbs={[{ label: course.title, href: home }, { label: "Lesson plans", href: plansHref(course.slug) }]}
        title={plan.title}
        subtitle={`Session ${plan.position} of ${total} · ${doc.passage} · ${doc.minutes} minutes · leader's plan`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        <div className="no-print flex justify-end"><PrintButton /></div>
        <article className="syllabus plan ui-card p-6 sm:p-10">
          <header>
            <p className="syllabus-home">{course.title} · Session {plan.position} of {total} · {chaptersLabel(plan.fromChapter, plan.toChapter, course.slug)}</p>
            <h2 className="syllabus-title">{plan.title}</h2>
            <p className="syllabus-sub">{doc.passage} · about {doc.minutes} minutes</p>
          </header>

          <section aria-labelledby="pl-idea">
            <h3 id="pl-idea" className="syllabus-h">The main point</h3>
            <p>{doc.bigIdea}</p>
          </section>

          <section aria-labelledby="pl-aims">
            <h3 id="pl-aims" className="syllabus-h">By the end of the session, the group will be able to</h3>
            <ul>
              {doc.objectives.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="pl-time">
            <h3 id="pl-time" className="syllabus-h">Shape of the session</h3>
            <div className="overflow-x-auto">
              <table className="syllabus-table">
                <tbody>
                  {timings(doc.minutes).map((t) => (
                    <tr key={t.name}>
                      <th scope="row">{t.name}</th>
                      <td className="tabular-nums">{t.minutes} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="pl-prep">
            <h3 id="pl-prep" className="syllabus-h">Before you lead: background</h3>
            {doc.background.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </section>

          <section aria-labelledby="pl-open">
            <h3 id="pl-open" className="syllabus-h">Open</h3>
            <p>{doc.opener}</p>
          </section>

          <section aria-labelledby="pl-read">
            <h3 id="pl-read" className="syllabus-h">Read the passage aloud</h3>
            <p className="plan-hint">Share the reading around the group, a passage each. The links open the text on this site.</p>
            <ul>
              {chapters.flatMap((c) =>
                c.lessons.map((l) => (
                  <li key={l.id}><a href={`/lessons/${l.id}`}>{l.title}</a></li>
                ))
              )}
            </ul>
          </section>

          <Questions id="pl-observe" title="Observe: what does the passage say?" hint="Keep the group in the text. Every answer should be something a person can point to." items={doc.observe} />
          <Questions id="pl-interpret" title="Interpret: what does it mean?" hint="Ask why, and let the group reason it out before you offer anything from the background." items={doc.interpret} />
          <Questions id="pl-apply" title="Apply: what do we do with it?" hint="Leave silence after each question. One honest answer is worth more than covering them all." items={doc.apply} />

          {doc.keyVerse && (
            <section aria-labelledby="pl-verse">
              <h3 id="pl-verse" className="syllabus-h">Key verse</h3>
              <blockquote className="plan-verse">
                <p>{doc.keyVerse.text}</p>
                <footer>{doc.keyVerse.ref}</footer>
              </blockquote>
            </section>
          )}

          {doc.crossReferences && doc.crossReferences.length > 0 && (
            <section aria-labelledby="pl-cross">
              <h3 id="pl-cross" className="syllabus-h">Other passages to have ready</h3>
              <ul>
                {doc.crossReferences.map((c, i) => (
                  <li key={i}><strong>{c.ref}.</strong> {c.note}</li>
                ))}
              </ul>
            </section>
          )}

          {doc.traditions && (
            <section aria-labelledby="pl-traditions">
              <h3 id="pl-traditions" className="syllabus-h">Where churches read this differently</h3>
              <p>{doc.traditions}</p>
              <p className="plan-hint">This plan does not settle the question. Teach it as your own church understands it.</p>
            </section>
          )}

          <section aria-labelledby="pl-close">
            <h3 id="pl-close" className="syllabus-h">Close</h3>
            <p>{doc.closing}</p>
          </section>

          <section aria-labelledby="pl-home">
            <h3 id="pl-home" className="syllabus-h">For the week ahead</h3>
            <p>{doc.takeHome}</p>
            <p className="plan-hint no-print">
              On this site the group can reread the passage, answer the reflection questions under each one, and look back over{" "}
              {chapters.map((c, i) => (
                <span key={c.position}>
                  {i > 0 && ", "}
                  <a href={reviewHref(course.slug, c.position)}>the {partWords(course.slug).one} {c.position} review</a>
                </span>
              ))}
              .
            </p>
          </section>

          <footer className="mt-8 border-t border-line pt-3 text-xs text-muted">
            <SourceCredit course={course} /> Study material written for Stilus LMS; review it against your own church&rsquo;s teaching before use.
          </footer>
        </article>
      </main>
    </>
  );
}

export default function PlanPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Plan {...props} />
    </Suspense>
  );
}
