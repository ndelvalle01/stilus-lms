import { notFound } from "next/navigation";
import { prisma } from "./db";
import { requireLearner } from "./auth";

// Course access. A person may open a course, its lessons and its exams only
// when the course has been assigned to them. The Admin may open every course.

type Person = { id: number; role: unknown };

// The courses a person may open: a list of course ids, or null for "every course".
export async function courseIdsFor(person: Person): Promise<number[] | null> {
  if (person.role === "ADMIN") return null;
  const rows = await prisma.enrollment.findMany({
    where: { learnerId: person.id },
    select: { courseId: true },
  });
  return rows.map((r) => r.courseId);
}

// A Prisma "where" for courses that keeps only the ones in the list.
export const onlyCourses = (ids: number[] | null) => (ids === null ? {} : { id: { in: ids } });

export async function mayOpenCourse(person: Person, courseId: number) {
  if (person.role === "ADMIN") return true;
  const row = await prisma.enrollment.findUnique({
    where: { learnerId_courseId: { learnerId: person.id, courseId } },
    select: { id: true },
  });
  return row !== null;
}

// May this person open that lesson? False when the lesson does not exist.
export async function mayOpenLesson(person: Person, lessonId: number) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { module: { select: { courseId: true } } },
  });
  return lesson !== null && (await mayOpenCourse(person, lesson.module.courseId));
}

// For any page inside a course: returns the signed-in person. Signed-out
// visitors go to the sign-in page; anyone without the course sees "not found".
export async function requireCourse(courseId: number) {
  const me = await requireLearner();
  if (!(await mayOpenCourse(me, courseId))) notFound();
  return me;
}
