"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { mayOpenCourse } from "@/lib/access";

// Sets the score a student's best attempt must reach for an exam to count as passed.
export async function setPassMark(formData: FormData) {
  const me = await requireLearner();
  const courseId = Number(formData.get("courseId"));
  const course = Number.isInteger(courseId)
    ? await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, slug: true } })
    : null;
  if (!course) redirect("/reports");
  const path = `/reports/courses/${course.slug}`;
  if (!(await can(me, "report", "update")) || !(await mayOpenCourse(me, course.id)))
    redirect(`${path}?error=${encodeURIComponent("Your role does not allow changing the pass mark.")}`);
  // A course and its pass mark are shared by every organization, so only the organization that runs the site sets it.
  if (!me.organization.isHome)
    redirect(`${path}?error=${encodeURIComponent("The pass mark is shared by every organization and is set by the platform's Admin.")}`);
  const mark = Number(formData.get("passMark"));
  if (!Number.isInteger(mark) || mark < 1 || mark > 100)
    redirect(`${path}?error=${encodeURIComponent("The pass mark must be a whole number from 1 to 100.")}`);
  await prisma.course.update({ where: { id: course.id }, data: { passMark: mark } });
  redirect(`${path}?ok=${encodeURIComponent(`Pass mark set to ${mark}%.`)}`);
}
