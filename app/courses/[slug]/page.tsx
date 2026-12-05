import { partWords } from "@/lib/parts";
import { examScope } from "@/lib/org";
import { plansHref } from "@/lib/plans";
import SourceCredit from "@/app/SourceCredit";
import { fromOpenStax } from "@/lib/source";
import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { CourseSkeleton } from "@/app/Skeletons";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCourse } from "@/lib/access";
import { dayText, myClassrooms, scoreText, timingText } from "@/lib/classrooms";
import { chapterSchedule, expectedFraction, PACE_TOLERANCE, targetChapter } from "@/lib/pacing";
import { UNITS, type Unit } from "@/lib/units";
import { examHours, readingHours, schedule, type Activity } from "@/lib/cpm";
import CourseTabs, { type Tab } from "@/app/CourseTabs";
import Roadmap, { RoadmapLegend, type RoadmapNode } from "./Roadmap";

type Params = Promise<{ slug: string }>;

async function Landing({ params }: { params: Params }) {
  const { slug } = await params;
  const course = await prisma.course.findUnique({
    where: { slug },
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: {
          lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } },
          assessments: {
            where: { ...(await examScope()), kind: "EXAM", status: "PUBLISHED" },
            orderBy: { id: "asc" },
            select: { id: true, title: true, timeLimitMinutes: true, _count: { select: { questions: true } } },
          },
        },
      },
    },
  });
  if (!course) notFound();
  const me = await requireCourse(course.id);
  const classrooms = await myClassrooms(me, course.id);

  const w = partWords(course.slug);
  // For the roadmap: how long each chapter's text is, and what this person has finished.
  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const examIds = course.modules.flatMap((m) => m.assessments.map((e) => e.id));
  const [lengths, progress, attempts] = await Promise.all([
    prisma.$queryRaw<{ moduleId: number; chars: number }[]>`
      SELECT l."moduleId" AS "moduleId", COALESCE(SUM(LENGTH(l."searchText")), 0)::int AS chars
      FROM "Lesson" l JOIN "Module" m ON m.id = l."moduleId"
      WHERE m."courseId" = ${course.id}
      GROUP BY l."moduleId"`,
    prisma.lessonProgress.findMany({
      where: { learnerId: me.id, lessonId: { in: lessonIds } },
      select: { lessonId: true },
    }),
    prisma.attempt.findMany({
      where: { learnerId: me.id, assessmentId: { in: examIds }, submittedAt: { not: null } },
      select: { assessmentId: true, score: true },
    }),
  ]);
  // Session plans are for staff; a student is never told they exist.
  const planCount = me.role === "LEARNER" ? 0 : await prisma.lessonPlan.count({ where: { courseId: course.id } });
  const charsOf = new Map<number, number>(lengths.map((r): [number, number] => [r.moduleId, Number(r.chars)]));
  const read = new Set<number>(progress.map((p) => p.lessonId));
  const best = new Map<number, number>();
  for (const a of attempts) best.set(a.assessmentId, Math.max(best.get(a.assessmentId) ?? 0, a.score ?? 0));

  // The activities of the course, in the order the critical path method needs.
  const activities: Activity[] = [];
  const facts = new Map<string, Pick<RoadmapNode, "title" | "detail" | "state" | "href">>();
  course.modules.forEach((m, i) => {
    const readId = `read-${m.id}`;
    const doneCount = m.lessons.filter((l) => read.has(l.id)).length;
    const nextLesson = m.lessons.find((l) => !read.has(l.id)) ?? m.lessons[0];
    activities.push({
      id: readId,
      kind: "read",
      chapter: m.position,
      label: m.title,
      hours: readingHours(charsOf.get(m.id) ?? 0, m.lessons.length),
      after: i > 0 ? [`read-${course.modules[i - 1].id}`] : [],
    });
    facts.set(readId, {
      title: m.title,
      detail: `${doneCount} of ${m.lessons.length} lessons`,
      state: m.lessons.length > 0 && doneCount === m.lessons.length ? "done" : doneCount > 0 ? "started" : "todo",
      href: nextLesson ? `/lessons/${nextLesson.id}` : `/courses/${course.slug}`,
    });
    if (m.assessments.length > 0) {
      const examId = `exam-${m.id}`;
      const taken = m.assessments.filter((e) => best.has(e.id));
      const passed = m.assessments.filter((e) => (best.get(e.id) ?? -1) >= course.passMark);
      const top = Math.max(0, ...taken.map((e) => best.get(e.id) ?? 0));
      activities.push({
        id: examId,
        kind: "exam",
        chapter: m.position,
        label: m.title,
        hours: m.assessments.reduce((h, e) => h + examHours(e.timeLimitMinutes, e._count.questions), 0),
        after: [readId],
      });
      facts.set(examId, {
        title: m.assessments.length === 1 ? m.assessments[0].title : `${m.assessments.length} exams`,
        detail: taken.length === 0 ? "not taken" : `best ${Math.round(top)}%`,
        // Done means passed: the best score on every exam of the chapter reached the pass mark.
        state: passed.length === m.assessments.length ? "done" : taken.length > 0 ? "started" : "todo",
        href: `/exams/${(m.assessments.find((e) => !passed.includes(e)) ?? m.assessments[0]).id}`,
      });
    }
  });
  const plan = schedule(activities);
  const roadmap: RoadmapNode[] = plan.nodes.map((n) => ({ ...n, ...facts.get(n.id)! }));
  const here = roadmap.find((n) => n.kind === "read" && n.state !== "done") ?? roadmap.find((n) => n.state !== "done");
  const workHours = roadmap.reduce((h, n) => h + n.hours, 0);
  const doneHours = roadmap.reduce((h, n) => {
    if (n.kind === "exam") return h + (n.state === "done" ? n.hours : 0);
    const [done, of] = n.detail.split(" of ").map((x) => parseInt(x, 10));
    return h + (of > 0 ? (n.hours * done) / of : 0);
  }, 0);
  const chaptersDone = roadmap.filter((n) => n.kind === "read" && n.state === "done").length;
  const criticalCount = roadmap.filter((n) => n.critical).length;
  const pathLine = !here
    ? "Course complete. Every activity on the critical path is done."
    : `${chaptersDone} of ${course.modules.length} ${w.many} read · about ${Math.max(0, workHours - doneHours).toFixed(1)} study hours remain · next: ${w.One} ${here.chapter}`;

  // Where a student's classroom says they should be today, from the same study hours.
  const chapterHours = course.modules.map((m) => ({
    position: m.position,
    title: m.title,
    hours: roadmap.filter((n) => n.chapter === m.position).reduce((h, n) => h + n.hours, 0),
  }));
  const paceNote = (c: { startDate: Date; endDate: Date }) => {
    const today = new Date();
    if (today < c.startDate || workHours <= 0) return "";
    const target = targetChapter(chapterSchedule(chapterHours, c.startDate, c.endDate), today);
    const behind = doneHours / workHours < expectedFraction(c.startDate, c.endDate, today) - PACE_TOLERANCE;
    return ` · today's target: ${w.One} ${target?.position ?? "—"} · you are ${behind ? "behind schedule" : "on schedule"}`;
  };

  const chapters = course.modules.map((m) => ({
    id: m.id,
    position: m.position,
    title: m.title,
    lessons: m.lessons,
    exams: m.assessments,
  }));

  // A book with no groupings defined gets a single tab holding every chapter.
  const units: Unit[] = UNITS[course.slug] ?? [
    { key: "all", label: `All ${w.many}`, blurb: "", from: 1, to: 9999, theme: "violet" },
  ];
  const tabs: Tab[] = units
    .map((u) => ({
      key: u.key,
      label: u.label,
      blurb: u.blurb,
      theme: u.theme,
      chapters: chapters.filter((c) => c.position >= u.from && c.position <= u.to),
    }))
    .filter((t) => t.chapters.length > 0);

  const lessonCount = chapters.reduce((n, c) => n + c.lessons.length, 0);
  const examCount = chapters.reduce((n, c) => n + c.exams.length, 0);
  const firstLesson = chapters[0]?.lessons[0];
  const stats = [
    { value: chapters.length, label: w.many },
    { value: lessonCount, label: "lessons" },
    { value: examCount, label: examCount === 1 ? "exam" : "exams" },
  ];

  return (
    <>
      <header className="ui-hero">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <p className="ui-eyebrow">
            <a href="/" className="ui-crumb">
              ← Course Library
            </a>{" "}
            · {fromOpenStax(course) ? "OpenStax course" : course.publisher}
          </p>
          <h1 className="ui-hero-title mt-2 text-4xl sm:text-5xl">{course.title}</h1>
          <p className="ui-hero-muted mt-3 max-w-2xl text-lg">
            {fromOpenStax(course)
              ? "Read each lesson, practice with exercises, and measure your progress with chapter exams."
              : "Read each passage, think over the questions that follow it, and bring them to your group."}
          </p>
          {planCount > 0 && (
            <p className="mt-4">
              <a className="ui-crumb" href={plansHref(course.slug)}>
                Lesson plans for leaders ({planCount} {planCount === 1 ? "session" : "sessions"}) →
              </a>
            </p>
          )}

          <dl className="mt-7 flex flex-wrap gap-3">
            {stats.map((s) => (
              <div key={s.label} className="ui-stat">
                <dd>{s.value}</dd>
                <dt>{s.label}</dt>
              </div>
            ))}
          </dl>

          {classrooms.map((c) => (
            <p key={c.id} className="ui-path mt-6">
              <span className={`ui-path-tag ${c.status === "OPEN" ? "is-open" : "is-closed"}`}>Classroom</span>
              <span>
                {withId(c)} · taught by {c.teacher} · {dayText(c.startDate)} to {dayText(c.endDate)} ·{" "}
                {c.status === "OPEN"
                  ? timingText(c.startDate, c.endDate) + paceNote(c)
                  : `closed${c.closedAt ? ` ${dayText(c.closedAt)}` : ""} · your end of course average: ${scoreText(c.finalAverage)}`}
              </span>
              <a className="ui-crumb" href={`/announcements/${c.id}`}>
                Announcements{c.newAnnouncements > 0 && <strong> ({c.newAnnouncements} new)</strong>} →
              </a>
              <a className="ui-crumb" href={`/forum/${c.id}`}>
                Forum{c.newThreads > 0 && <strong> ({c.newThreads} new)</strong>} →
              </a>
              <a className="ui-crumb" href={`/syllabus/${c.id}`}>Syllabus →</a>
              <a className="ui-crumb" href={`/grades/${c.id}`}>My grades →</a>
              <a className="ui-crumb" href="/assignments">My assignments →</a>
            </p>
          ))}

          {roadmap.length > 0 && (
            <p className="ui-path mt-6">
              <span className="ui-path-tag">Critical path</span>
              <span>{pathLine}</span>
              <a className="ui-crumb" href="#roadmap">View roadmap →</a>
            </p>
          )}

          {firstLesson && (
            <a
              href={here ? here.href : `/lessons/${firstLesson.id}`}
              className="ui-btn ui-btn-light mt-6 px-6 py-3"
            >
              {!here ? `Review ${w.One} 1 →` : doneHours > 0 ? `Continue with ${w.One} ${here.chapter} →` : `Start with ${w.One} 1 →`}
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        <CourseTabs
          tabs={tabs}
          reviewBase={`/courses/${course.slug}/review`}
          word={w.One}
          roadmap={
            roadmap.length === 0 ? null : (
              <>
                <p className="text-lg text-muted">
                  The critical path to completing this course: {criticalCount} activities and{" "}
                  {plan.total.toFixed(1)} study hours, start to finish.
                </p>
                <p className="mt-2 text-sm text-muted">
                  Chapters are read in order, and each exam follows its chapter. Reading is the spine of the
                  course, so it has no float. An exam off the red path can wait without delaying the finish,
                  though taking it straight after its chapter is the better way to learn. An exam is done once
                  your best score reaches the pass mark of {course.passMark}%. Hours are estimates
                  from the length of each chapter and the size of each exam. Select a box to open it.
                </p>
                <RoadmapLegend />
                <Roadmap nodes={roadmap} total={plan.total} hereId={here?.id ?? null} word={w.One} />
                <details className="mt-6 text-sm">
                  <summary className="ui-link cursor-pointer">Show the roadmap as a table</summary>
                  <div className="mt-3 overflow-x-auto">
                    <table className="ui-table ui-matrix w-full">
                      <thead>
                        <tr>
                          <th scope="col">Activity</th>
                          <th scope="col">Status</th>
                          <th scope="col" className="text-right">Hours</th>
                          <th scope="col" className="text-right">Earliest start</th>
                          <th scope="col" className="text-right">Earliest finish</th>
                          <th scope="col" className="text-right">Latest start</th>
                          <th scope="col" className="text-right">Latest finish</th>
                          <th scope="col" className="text-right">Float</th>
                          <th scope="col">Critical</th>
                        </tr>
                      </thead>
                      <tbody>
                        {roadmap.map((n) => (
                          <tr key={n.id}>
                            <th scope="row">
                              <a className="ui-link" href={n.href}>
                                {w.One} {n.chapter} {n.kind === "read" ? "reading" : "exam"}
                              </a>
                              <span className="block text-xs font-normal text-muted">{n.title}</span>
                            </th>
                            <td>{n.detail}</td>
                            {[n.hours, n.es, n.ef, n.ls, n.lf, n.float].map((v, i) => (
                              <td key={i} className="text-right tabular-nums">{v.toFixed(1)}</td>
                            ))}
                            <td>{n.critical ? "Yes" : "No"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )
          }
        />

        <footer className="mt-12 border-t border-line pt-4 text-xs text-muted">
          <SourceCredit course={course} verb="Content from" />
        </footer>
      </main>
    </>
  );
}

export default function CoursePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Landing params={params} />
    </Suspense>
  );
}
