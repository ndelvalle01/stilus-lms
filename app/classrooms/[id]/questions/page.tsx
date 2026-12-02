import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { can } from "@/lib/entitlements";
import { examAnalysis } from "@/lib/reports";
import Banner from "@/app/Banner";
import RichText from "@/app/RichText";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";

type Props = { params: Promise<{ id: string }> };

const HARDEST = 5; // questions listed for each exam

async function Questions({ params }: Props) {
  const { me, classroom, tabs } = await classroomView((await params).id);
  const seeReports = await can(me, "report", "read");
  const roster = classroom.students.map((s) => s.learnerId);
  const exams = await prisma.assessment.findMany({
    where: { kind: "EXAM", status: "PUBLISHED", module: { courseId: classroom.courseId } },
    orderBy: [{ module: { position: "asc" } }, { id: "asc" }],
    select: { id: true, title: true, module: { select: { position: true } } },
  });
  const analysed = await Promise.all(
    exams.map(async (e) => ({ exam: e, a: await examAnalysis(e.id, classroom.course.passMark, roster) }))
  );
  const taken = analysed.filter((x) => x.a.attempts > 0);

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Question analysis"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · this classroom's students only`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        <section aria-label="About this page" className="ui-card p-6">
          <p className="text-sm text-muted">
            For each exam this classroom has taken, the {HARDEST} questions its students most often got wrong, with
            the wrong answer they chose most. A question most of the class misses points at something to reteach,
            or at a question to reword. Every submitted attempt counts, including retakes.
          </p>
          {taken.length === 0 && (
            <p className="mt-3 text-sm">
              {roster.length === 0 ? "No students are registered yet." : "No student in this classroom has submitted an exam yet."}
            </p>
          )}
        </section>

        {taken.map(({ exam, a }) => {
          const hardest = a.stats
            .filter((q) => q.answered > 0)
            .map((q) => {
              const wrong = q.choices.filter((c) => !c.isCorrect && c.picked > 0).sort((x, y) => y.picked - x.picked)[0];
              return { ...q, rate: (q.correct / q.answered) * 100, wrong };
            })
            .sort((x, y) => x.rate - y.rate)
            .slice(0, HARDEST);
          return (
            <section key={exam.id} aria-labelledby={`exam-${exam.id}`} className="ui-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id={`exam-${exam.id}`} className="text-xl font-bold">
                  Chapter {exam.module.position}: {exam.title}
                </h2>
                {seeReports && (
                  <a className="ui-btn-ghost text-sm" href={`/reports/exams/${exam.id}`}>
                    Every question, all students →
                  </a>
                )}
              </div>
              <p className="mt-1 text-sm text-muted">
                {a.attempts} {a.attempts === 1 ? "attempt" : "attempts"} by {a.students} of {roster.length} students ·
                average score {a.average === null ? "—" : `${Math.round(a.average)}%`}
              </p>
              <ol className="mt-4 space-y-4">
                {hardest.map((q) => (
                  <li key={q.id} className="ui-bar-row items-start">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">
                        Q{q.position}. <RichText text={q.prompt} />
                      </p>
                      <p className="mt-1 text-muted">
                        {q.wrong ? (
                          <>
                            Most-chosen wrong answer ({q.wrong.picked} of {q.answered}): <RichText text={q.wrong.text} />
                          </>
                        ) : (
                          "Nobody chose a wrong answer."
                        )}
                      </p>
                    </div>
                    <span className="ui-bar mt-1.5" aria-hidden="true">
                      <i className="ok" style={{ width: `${q.rate}%` }} />
                    </span>
                    <span className="text-sm tabular-nums">
                      <strong>{Math.round(q.rate)}%</strong> correct
                      <span className="block text-xs text-muted">{q.correct} of {q.answered}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </main>
    </>
  );
}

export default function QuestionsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Questions {...props} />
    </Suspense>
  );
}
