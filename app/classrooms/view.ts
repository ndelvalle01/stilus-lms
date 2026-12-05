import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { visibleClassrooms } from "@/lib/classrooms";

// What every page of a classroom starts from: the signed-in person, the
// classroom with its roster, and the links between its pages. Answers
// "not found" for anyone who may not see the classroom: it is open to the
// Admin, its teacher and the head of its course's department.
export async function classroomView(idParam: string) {
  const id = Number(idParam);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  if (!(await can(me, "classroom", "read"))) notFound();
  const found = await prisma.classroom.findFirst({
    where: { id, ...visibleClassrooms(me) },
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          passMark: true,
          // The department this organization files the course under, if any.
          departments: {
            where: { organizationId: me.organizationId },
            select: { department: { select: { id: true, name: true, college: { select: { name: true, university: { select: { name: true } } } } } } },
          },
        },
      },
      teacher: { select: { name: true } },
      closedBy: { select: { name: true } },
      students: {
        orderBy: { learner: { name: "asc" } },
        include: { learner: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  if (!found) notFound();
  const { departments, ...course } = found.course;
  const classroom = { ...found, course: { ...course, department: departments[0]?.department ?? null } };
  const base = `/classrooms/${classroom.id}`;
  const tabs = [
    { label: "← All classrooms", href: "/classrooms" },
    { label: "Roster", href: base },
    { label: "Syllabus", href: `${base}/syllabus` },
    { label: "Announcements", href: `${base}/announcements` },
    { label: "Forum", href: `/forum/${classroom.id}` },
    { label: "Assignments", href: `${base}/assignments` },
    { label: "Gradebook", href: `${base}/gradebook` },
    { label: "Grades and charts", href: `${base}/grades` },
    { label: "Pacing", href: `${base}/pacing` },
    { label: "Question analysis", href: `${base}/questions` },
    { label: "⌂ Course home", href: `/courses/${classroom.course.slug}` },
  ];
  // mine: the Admin and the classroom's own teacher may change it; a department head only looks.
  const mine = me.role === "ADMIN" || classroom.teacherId === me.id;
  return { me, classroom, tabs, mine, isOpen: classroom.status === "OPEN" };
}

export type ClassroomView = Awaited<ReturnType<typeof classroomView>>;
