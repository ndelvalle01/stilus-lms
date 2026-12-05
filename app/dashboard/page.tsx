import { partWords } from "@/lib/parts";
import { examScope } from "@/lib/org";
import { Suspense } from "react";
import { PanelsSkeleton } from "@/app/Skeletons";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { courseIdsFor, onlyCourses } from "@/lib/access";
import { weightedScore } from "@/lib/scoring";
import { UNITS } from "@/lib/units";
import { THEMES } from "@/app/themes";
import Banner from "@/app/Banner";

const CARD = "ui-card";
const HOME = [{ label: "⌂ Course Library", href: "/" }];

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function Bar({ value, color, label }: { value: number; color: string; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2.5 overflow-hidden rounded-full bg-soft"
    >
      <div className={`h-2.5 rounded-full ${color}`} style={{ width: `${value}%` }} />
    </div>
  );
}

async function Dashboard() {
  const learner = await requireLearner();
  if (!learner) {
    return (
      <>
        <Banner crumbs={[{ label: "Stilus LMS", href: "/" }]} title="Course Metrics" tabs={HOME} bar="ui-accent-bar" />
        <div className="mx-auto w-full max-w-6xl px-6 py-8">
          <main className={`max-w-md ${CARD} p-6 sm:p-8`}>
            <p>Sign in to see your progress.</p>
            <a className="ui-btn mt-4" href="/login">
              Sign in
            </a>
          </main>
        </div>
      </>
    );
  }

  const courses = await prisma.course.findMany({
    where: onlyCourses(await courseIdsFor(learner)),
    orderBy: { title: "asc" },
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: {
          lessons: { select: { id: true } },
          assessments: { where: { ...(await examScope()), kind: "EXAM", status: "PUBLISHED" }, orderBy: { id: "asc" }, select: { id: true, title: true } },
        },
      },
    },
  });
  if (courses.length === 0) return <main className="p-8">No courses have been assigned to you yet.</main>;

  const [progress, attempts, exercises] = await Promise.all([
    prisma.lessonProgress.findMany({ where: { learnerId: learner.id }, select: { lessonId: true } }),
    prisma.attempt.findMany({
      where: { learnerId: learner.id, submittedAt: { not: null } },
      orderBy: { submittedAt: "asc" },
      select: { assessmentId: true, score: true },
    }),
    prisma.exerciseResult.findMany({
      where: { learnerId: learner.id },
      orderBy: { updatedAt: "desc" },
      include: { assessment: { select: { title: true, lessonId: true } } },
    }),
  ]);
  const done = new Set(progress.map((p) => p.lessonId));

  // One report per course: progress, progress by section, and exam scores.
  const reports = courses.map((course) => {
    // Lessons completed out of lessons available, for any set of chapters.
    const tally = (from: number, to: number) => {
      const ids = course.modules
        .filter((m) => m.position >= from && m.position <= to)
        .flatMap((m) => m.lessons.map((l) => l.id));
      return { total: ids.length, completed: ids.filter((id) => done.has(id)).length };
    };
    const exams = course.modules.flatMap((m) =>
      m.assessments.map((a) => {
        const scores = attempts.filter((t) => t.assessmentId === a.id).map((t) => t.score ?? 0);
        return { ...a, chapter: m.position, tries: scores.length, weighted: weightedScore(scores) };
      })
    );
    return {
      course,
      overall: tally(1, Number.MAX_SAFE_INTEGER),
      units: (UNITS[course.slug] ?? []).map((u) => ({ ...u, ...tally(u.from, u.to) })),
      exams,
    };
  });

  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title="Course Metrics"
        subtitle={`Signed in as ${learner.name}`}
        tabs={HOME}
        bar="ui-accent-bar"
      />

      <main className="mx-auto w-full max-w-6xl space-y-10 px-6 py-8">
        {reports.map(({ course, overall, units, exams }) => (
          <section key={course.id} aria-labelledby={`course-${course.id}`}>
            <h2 id={`course-${course.id}`} className="text-2xl font-bold">
              <a className="underline-offset-4 hover:underline" href={`/courses/${course.slug}`}>
                {course.title}
              </a>
            </h2>

            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              <section className={`${CARD} p-6 sm:p-8`}>
                <h3 className="text-xl font-bold">Course progress</h3>
                <p className="mt-3 text-4xl font-bold">{percent(overall.completed, overall.total)}%</p>
                <p className="mt-1 text-sm text-muted">
                  {overall.completed} of {overall.total} lessons completed
                </p>
                <div className="mt-4">
                  <Bar
                    value={percent(overall.completed, overall.total)}
                    color="ui-accent-bar"
                    label={`${course.title} progress`}
                  />
                </div>
              </section>

              <section className={`${CARD} p-6 sm:p-8`}>
                <h3 className="text-xl font-bold">Progress by section</h3>
                <ul className="mt-4 space-y-4">
                  {units.map((u) => (
                    <li key={u.key}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-semibold">{u.label}</span>
                        <span>
                          {u.completed} of {u.total}
                        </span>
                      </div>
                      <Bar
                        value={percent(u.completed, u.total)}
                        color={THEMES[u.theme].bar}
                        label={`${course.title}: ${u.label}`}
                      />
                    </li>
                  ))}
                </ul>
              </section>

              <section className={`${CARD} p-6 sm:p-8 lg:col-span-2`}>
                <h3 className="text-xl font-bold">Exams</h3>
                <p className="mt-1 text-xs text-muted">Weighted score: recent attempts count more.</p>
                {exams.length === 0 ? (
                  <p className="mt-4 text-sm text-muted">No exams available yet.</p>
                ) : (
                  <table className="ui-table mt-4">
                    <thead>
                      <tr>
                        <th>Exam</th>
                        <th>Attempts</th>
                        <th>Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exams.map((e) => (
                        <tr key={e.id}>
                          <td>
                            <a className="ui-link" href={`/exams/${e.id}`}>{e.title}</a>
                            <span className="block text-xs text-muted">{partWords(course.slug).One} {e.chapter}</span>
                          </td>
                          <td>{e.tries}</td>
                          <td className="font-semibold">{e.weighted === null ? "—" : `${e.weighted.toFixed(1)}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          </section>
        ))}

        <section className={`${CARD} p-6 sm:p-8`}>
          <h2 className="text-xl font-bold">Exercises</h2>
          <p className="mt-1 text-xs text-muted">Practice sets you have completed, across all courses.</p>
          {exercises.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Finish an exercise set and it will appear here.</p>
          ) : (
            <table className="ui-table mt-4">
              <thead>
                <tr>
                  <th>Exercise set</th>
                  <th>Times</th>
                  <th>Latest</th>
                  <th>Best</th>
                </tr>
              </thead>
              <tbody>
                {exercises.map((x) => (
                  <tr key={x.id}>
                    <td>
                      {x.assessment.lessonId ? (
                        <a className="ui-link" href={`/lessons/${x.assessment.lessonId}`}>{x.assessment.title}</a>
                      ) : (
                        x.assessment.title
                      )}
                    </td>
                    <td>{x.completions}</td>
                    <td>{x.latestScore.toFixed(0)}%</td>
                    <td className="font-semibold">{x.bestScore.toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
