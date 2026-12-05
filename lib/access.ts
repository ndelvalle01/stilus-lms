import { notFound } from "next/navigation";
import { currentTenant, prisma } from "./db";
import { requireLearner } from "./auth";

// Course access. A person may open a course, its lessons and its exams only
// when the course has been assigned to them. The Admin may open every course.

type Person = { id: number; role: unknown };

// Is this request from an organization that must not be shown courses whose
// licence forbids commercial use? lib/db.ts hides those courses from every
// query on a course; the checks below also keep them out of lists of course ids.
async function nonCommercialHidden() {
  const tenant = await currentTenant();
  return tenant.kind !== "system" && !(tenant.kind === "org" && tenant.nonCommercial === true);
}

// The courses a person may open: a list of course ids, or null for "every course".
export async function courseIdsFor(person: Person): Promise<number[] | null> {
  const hidden = await nonCommercialHidden();
  if (person.role === "ADMIN") {
    if (!hidden) return null;
    // `prisma.course` already leaves the hidden courses out.
    return (await prisma.course.findMany({ select: { id: true } })).map((c) => c.id);
  }
  const rows = await prisma.enrollment.findMany({
    where: { learnerId: person.id, ...(hidden ? { course: { nonCommercial: false } } : {}) },
    select: { courseId: true },
  });
  return rows.map((r) => r.courseId);
}

// A Prisma "where" for courses that keeps only the ones in the list.
export const onlyCourses = (ids: number[] | null) => (ids === null ? {} : { id: { in: ids } });

export async function mayOpenCourse(person: Person, courseId: number) {
  // A course hidden from this organization is not found here, whoever asks.
  if ((await nonCommercialHidden()) && (await prisma.course.count({ where: { id: courseId } })) === 0) return false;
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
