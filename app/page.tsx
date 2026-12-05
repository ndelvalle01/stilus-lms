import { partWords } from "@/lib/parts";
import { examScope } from "@/lib/org";
import { isKjv, kjvPlace } from "@/lib/kjv";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { courseIdsFor, onlyCourses } from "@/lib/access";
import { SUBJECTS, catalogEntry } from "@/lib/books";
import { splitPages } from "@/lib/paging";
import CourseLibrary, { type LibraryCourse, type RecentLesson } from "./CourseLibrary";
import { LibrarySkeleton } from "./Skeletons";

const RECENT = 3;

async function Library() {
  // Only the courses assigned to this person; the Admin sees every course.
  const learner = await requireLearner();
  const courseIds = await courseIdsFor(learner);
  const [courses] = await Promise.all([
    prisma.course.findMany({
      where: onlyCourses(courseIds),
      orderBy: { title: "asc" },
      include: {
        modules: {
          orderBy: { position: "asc" },
          include: {
            lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } },
            assessments: { where: { ...(await examScope()), kind: "EXAM", status: "PUBLISHED" }, select: { id: true } },
          },
        },
      },
    }),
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

  // "Continue where you left off": the lessons opened most recently, newest first.
  const visits = learner
    ? await prisma.lessonVisit.findMany({
        // Lessons from a course that is no longer assigned are left out.
        where: {
          learnerId: learner.id,
          ...(courseIds === null ? {} : { lesson: { module: { courseId: { in: courseIds } } } }),
        },
        orderBy: { updatedAt: "desc" },
        take: RECENT,
        select: {
          page: true,
          updatedAt: true,
          lesson: {
            select: {
              id: true,
              title: true,
              content: true,
              module: {
                select: { position: true, title: true, course: { select: { slug: true, title: true } } },
              },
            },
          },
        },
      })
    : [];
  const recent: RecentLesson[] = visits.map((v) => {
    const pages = splitPages(v.lesson.content).length;
    const page = Math.min(v.page, pages);
    const book = catalogEntry(v.lesson.module.course.slug);
    return {
      lessonId: v.lesson.id,
      title: v.lesson.title,
      course: v.lesson.module.course.title,
      chapter: `${partWords(v.lesson.module.course.slug).One} ${v.lesson.module.position}: ${v.lesson.module.title}`,
      subject: book?.subject ?? "Other",
      icon: book?.icon ?? v.lesson.module.course.title.charAt(0),
      page,
      pages,
      finished: done?.has(v.lesson.id) ?? false,
      when: v.updatedAt.toISOString(),
    };
  });

  const items: LibraryCourse[] = courses.map((course) => {
    const lessons = course.modules.flatMap((m) => m.lessons); // in reading order
    const book = catalogEntry(course.slug);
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

  // The books of the Bible come after the textbooks, in the order they stand in the Bible.
  items.sort((x, y) => Number(isKjv(x.slug)) - Number(isKjv(y.slug)) || (isKjv(x.slug) && isKjv(y.slug) ? kjvPlace(x.slug) - kjvPlace(y.slug) : 0));
  return <CourseLibrary courses={items} subjects={[...SUBJECTS]} recent={recent} />;
}

export default function Home() {
  return (
    <Suspense fallback={<LibrarySkeleton />}>
      <Library />
    </Suspense>
  );
}
