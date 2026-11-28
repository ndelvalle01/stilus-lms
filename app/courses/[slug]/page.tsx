import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { UNITS, type Unit } from "@/lib/units";
import CourseTabs, { type Tab } from "@/app/CourseTabs";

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
          assessments: { where: { kind: "EXAM" }, select: { id: true, title: true } },
        },
      },
    },
  });
  if (!course) notFound();

  const chapters = course.modules.map((m) => ({
    id: m.id,
    position: m.position,
    title: m.title,
    lessons: m.lessons,
    exams: m.assessments,
  }));

  // A book with no groupings defined gets a single tab holding every chapter.
  const units: Unit[] = UNITS[course.slug] ?? [
    { key: "all", label: "All chapters", blurb: "", from: 1, to: 9999, theme: "violet" },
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
    { value: chapters.length, label: "chapters" },
    { value: lessonCount, label: "lessons" },
    { value: examCount, label: examCount === 1 ? "exam" : "exams" },
  ];

  return (
    <>
      <header
        className="text-white"
        style={{ backgroundImage: "linear-gradient(135deg, #312e81, #7e22ce 55%, #c026d3)" }}
      >
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-sm font-semibold uppercase tracking-widest opacity-80">
            <a href="/" className="underline-offset-4 hover:underline">
              ← All courses
            </a>{" "}
            · OpenStax course
          </p>
          <h1 className="mt-2 text-4xl font-bold sm:text-5xl">{course.title}</h1>
          <p className="mt-3 max-w-2xl text-lg opacity-90">
            Read each lesson, practice with exercises, and measure your progress with chapter exams.
          </p>

          <dl className="mt-8 flex flex-wrap gap-3">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl bg-white/15 px-5 py-3">
                <dd className="text-2xl font-bold">{s.value}</dd>
                <dt className="text-sm opacity-90">{s.label}</dt>
              </div>
            ))}
          </dl>

          {firstLesson && (
            <a
              href={`/lessons/${firstLesson.id}`}
              className="mt-8 inline-block rounded-full bg-white px-6 py-3 font-semibold text-indigo-900 hover:bg-indigo-50"
            >
              Start with Chapter 1 →
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <CourseTabs tabs={tabs} />

        <footer className="mt-12 border-t pt-4 text-xs">
          Content from {course.sourceBook} by OpenStax, licensed under {course.license}. Access for
          free at{" "}
          <a className="underline" href={course.attributionUrl}>
            {course.attributionUrl}
          </a>
        </footer>
      </main>
    </>
  );
}

export default function CoursePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="p-8">Loading course…</p>}>
      <Landing params={params} />
    </Suspense>
  );
}
