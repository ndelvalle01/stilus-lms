import { Suspense } from "react";
import { CourseSkeleton } from "@/app/Skeletons";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireCourse } from "@/lib/access";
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
          assessments: { where: { kind: "EXAM", status: "PUBLISHED" }, orderBy: { id: "asc" }, select: { id: true, title: true } },
        },
      },
    },
  });
  if (!course) notFound();
  await requireCourse(course.id);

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
      <header className="ui-hero">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <p className="ui-eyebrow">
            <a href="/" className="ui-crumb">
              ← Course Library
            </a>{" "}
            · OpenStax course
          </p>
          <h1 className="ui-hero-title mt-2 text-4xl sm:text-5xl">{course.title}</h1>
          <p className="ui-hero-muted mt-3 max-w-2xl text-lg">
            Read each lesson, practice with exercises, and measure your progress with chapter exams.
          </p>

          <dl className="mt-7 flex flex-wrap gap-3">
            {stats.map((s) => (
              <div key={s.label} className="ui-stat">
                <dd>{s.value}</dd>
                <dt>{s.label}</dt>
              </div>
            ))}
          </dl>

          {firstLesson && (
            <a
              href={`/lessons/${firstLesson.id}`}
              className="ui-btn ui-btn-light mt-7 px-6 py-3"
            >
              Start with Chapter 1 →
            </a>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        <CourseTabs tabs={tabs} />

        <footer className="mt-12 border-t border-line pt-4 text-xs text-muted">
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
    <Suspense fallback={<CourseSkeleton />}>
      <Landing params={params} />
    </Suspense>
  );
}
