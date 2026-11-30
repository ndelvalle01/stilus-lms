import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { examAnalysis } from "@/lib/reports";
import Banner from "@/app/Banner";
import RichText from "@/app/RichText";
import { PanelsSkeleton } from "@/app/Skeletons";
import { covers, percent, reportViewer } from "@/app/reports/access";

type Props = { params: Promise<{ id: string }> };

async function Analysis({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const { courseIds } = await reportViewer();
  const exam = await prisma.assessment.findFirst({
    where: { id, kind: "EXAM", status: { in: ["PUBLISHED", "RETIRED"] } },
    select: {
      id: true,
      title: true,
      module: {
        select: { position: true, title: true, course: { select: { id: true, slug: true, title: true, passMark: true } } },
      },
    },
  });
  if (!exam || !covers(courseIds, exam.module.course.id)) notFound();
  const course = exam.module.course;
  const a = await examAnalysis(exam.id, course.passMark);
  const concerns = a.stats.filter((q) => q.concern).length;

  return (
    <>
      <Banner
        crumbs={[
          { label: "Reports", href: "/reports" },
          { label: course.title, href: `/reports/courses/${course.slug}` },
        ]}
        title={exam.title}
        subtitle={`Chapter ${exam.module.position}: ${exam.module.title} · students' submitted attempts only`}
        tabs={[{ label: "← Course roster", href: `/reports/courses/${course.slug}` }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        <section aria-label="Summary" className="ui-card p-6">
          <dl className="ui-facts">
            <div><dt>Attempts</dt><dd>{a.attempts}</dd></div>
            <div><dt>Students</dt><dd>{a.students}</dd></div>
            <div><dt>Average score</dt><dd>{percent(a.average)}</dd></div>
            <div><dt>Attempts at or above {course.passMark}%</dt><dd>{a.passRate === null ? "—" : percent(a.passRate * 100)}</dd></div>
            <div><dt>Questions to check</dt><dd>{concerns}</dd></div>
          </dl>
          {a.attempts === 0 && <p className="mt-4 text-sm text-muted">No student has submitted this exam yet.</p>}
        </section>

        <ol className="space-y-4">
          {a.stats.map((q) => {
            const rate = q.answered > 0 ? (q.correct / q.answered) * 100 : null;
            return (
              <li key={q.id} className={`ui-card p-5 ${q.concern ? "ui-concern" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="font-semibold">
                    {q.position}. <RichText text={q.prompt} />
                  </p>
                  <span className="whitespace-nowrap text-sm tabular-nums">
                    <strong>{percent(rate)}</strong> correct <span className="text-muted">({q.correct} of {q.answered})</span>
                  </span>
                </div>
                {q.concern && <p className="ui-flash ui-flash-error mt-3 text-sm">{q.concern}</p>}
                <ul className="mt-3 space-y-1.5 text-sm">
                  {q.choices.map((c) => {
                    const share = q.answered > 0 ? (c.picked / q.answered) * 100 : 0;
                    return (
                      <li key={c.id} className="ui-bar-row">
                        <span className={c.isCorrect ? "ui-right" : undefined}>
                          {c.isCorrect ? "✓ " : ""}
                          <RichText text={c.text} />
                        </span>
                        <span className="ui-bar" aria-hidden="true">
                          <i className={c.isCorrect ? "ok" : undefined} style={{ width: `${share}%` }} />
                        </span>
                        <span className="tabular-nums text-muted">
                          {c.picked} · {Math.round(share)}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </main>
    </>
  );
}

export default function ExamReportPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Analysis {...props} />
    </Suspense>
  );
}
