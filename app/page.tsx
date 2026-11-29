import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { BOOKS, SUBJECTS } from "@/lib/books";
import CourseLibrary, { type LibraryCourse } from "./CourseLibrary";

async function Library() {
  const [courses, learner] = await Promise.all([
    prisma.course.findMany({
      orderBy: { title: "asc" },
      include: {
        modules: {
          orderBy: { position: "asc" },
          include: {
            lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } },
            assessments: { where: { kind: "EXAM" }, select: { id: true } },
          },
        },
      },
    }),
    getCurrentLearner(),
  ]);

  // Which lessons the signed-in learner has finished, across every course.
  const done = learner
    ? new Set(
        (
          await prisma.lessonProgress.findMany({
            where: { learnerId: learner.id },
            select: { lessonId: true },
          })
        ).map((p) => p.lessonId)
      )
    : null;

  const items: LibraryCourse[] = courses.map((course) => {
    const lessons = course.modules.flatMap((m) => m.lessons); // in reading order
    const book = BOOKS[course.slug];
    return {
      slug: course.slug,
      title: course.title,
      blurb: book?.blurb ?? "",
      subject: book?.subject ?? "Other",
      icon: book?.icon ?? course.title.charAt(0),
      chapters: course.modules.length,
      exams: course.modules.reduce((n, m) => n + m.assessments.length, 0),
      lessons,
      completed: done ? lessons.filter((l) => done.has(l.id)).length : null,
      nextLessonId: done ? (lessons.find((l) => !done.has(l.id))?.id ?? null) : null,
    };
  });

  return <CourseLibrary courses={items} subjects={[...SUBJECTS]} />;
}

export default function Home() {
  return (
    <Suspense fallback={<p className="p-8">Loading the Course Library…</p>}>
      <Library />
    </Suspense>
  );
}
