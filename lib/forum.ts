import { notFound } from "next/navigation";
import { prisma } from "./db";
import { requireLearner } from "./auth";
import { can } from "./entitlements";
import { visibleClassrooms } from "./classrooms";

// The discussion forum of a classroom. Everyone in the classroom, its students
// and its teacher, may start a thread and reply. The teacher and the Admin
// moderate: they may delete any post, and pin or lock a thread. Others who may
// view the classroom (a department head, dean or president) read only.

export const MAX_TITLE = 150;
export const MAX_BODY = 5000;

export type ForumRole = "moderator" | "student" | "viewer";

// Who the signed-in person is to this classroom's forum. Answers "not found"
// for anyone who has no business in the classroom.
export async function forumAccess(idParam: string | number) {
  const id = Number(idParam);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const classroom = await prisma.classroom.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      teacherId: true,
      teacher: { select: { name: true } },
      course: { select: { id: true, slug: true, title: true } },
    },
  });
  if (!classroom) notFound();
  let role: ForumRole | null = null;
  if (me.role === "ADMIN" || classroom.teacherId === me.id) role = "moderator";
  else if (await prisma.classroomStudent.findUnique({ where: { classroomId_learnerId: { classroomId: id, learnerId: me.id } }, select: { id: true } })) role = "student";
  else if ((await can(me, "classroom", "read")) && (await prisma.classroom.findFirst({ where: { id, ...visibleClassrooms(me) }, select: { id: true } }))) role = "viewer";
  if (!role) notFound();
  const open = classroom.status === "OPEN";
  return {
    me,
    classroom,
    role,
    open,
    moderator: role === "moderator",
    // Posting stops when the classroom closes; the forum stays readable.
    mayPost: open && role !== "viewer",
  };
}

export type ForumAccess = Awaited<ReturnType<typeof forumAccess>>;

// The links across the top of a forum page: the classroom's own tabs for its
// staff, the student's classroom pages for a student.
export function forumTabs(a: ForumAccess, inThread = false) {
  const id = a.classroom.id;
  const back = inThread ? [{ label: "← All threads", href: `/forum/${id}` }] : [];
  if (a.role === "student")
    return [
      ...back,
      { label: "⌂ Course home", href: `/courses/${a.classroom.course.slug}` },
      { label: "Announcements", href: `/announcements/${id}` },
      { label: "Syllabus", href: `/syllabus/${id}` },
      { label: "My grades", href: `/grades/${id}` },
    ];
  const base = `/classrooms/${id}`;
  return [
    ...back,
    { label: "← Classroom", href: base },
    { label: "Syllabus", href: `${base}/syllabus` },
    { label: "Announcements", href: `${base}/announcements` },
    { label: "Assignments", href: `${base}/assignments` },
    { label: "Gradebook", href: `${base}/gradebook` },
  ];
}
