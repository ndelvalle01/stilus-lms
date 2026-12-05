import { prisma } from "./db";

// Classrooms. A classroom is one run of one course: a teacher, a roster of
// students, a start date and an end date. While it is open its figures are
// worked out live; closing it saves them so they never change afterwards.

type Person = { id: number; role: unknown };

const DAY_MS = 86_400_000;
export const MAX_WEEKS = 104; // longest duration a classroom can be given in weeks

// A date typed into a form ("2027-01-11") as midnight UTC, or null when it is not a real date.
export function parseDay(value: unknown): Date | null {
  const text = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text ? date : null;
}

export const dayText = (date: Date) => date.toISOString().slice(0, 10);

// An average as shown on classroom pages, to one decimal place.
export const scoreText = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);

// Days from the start date to the end date, counting both.
export const durationDays = (start: Date, end: Date) => Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;

// The last day of a classroom that runs for a number of whole weeks.
export const endFromWeeks = (start: Date, weeks: number) => new Date(start.getTime() + (weeks * 7 - 1) * DAY_MS);

export function durationLabel(start: Date, end: Date) {
  const days = durationDays(start, end);
  if (days % 7 === 0) return `${days / 7} ${days === 7 ? "week" : "weeks"}`;
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"}`;
  return `${(days / 7).toFixed(1)} weeks (${days} days)`;
}

// A Prisma "where" for the classrooms a person works with: the Admin every
// classroom, anyone else the ones they teach.
export const ownClassrooms = (me: Person) => (me.role === "ADMIN" ? {} : { teacherId: me.id });

// A Prisma "where" for the classrooms a person may look at: their own, plus,
// for the head of a department, every classroom of that department's courses,
// for the dean of a college, every classroom of its departments' courses, and
// for the president of a university, every classroom of its colleges.
// Looking is all a head, dean or president gets; changes still go through ownClassrooms.
export const visibleClassrooms = (me: Person) =>
  me.role === "ADMIN"
    ? {}
    : {
        OR: [
          { teacherId: me.id },
          { course: { departments: { some: { department: { headId: me.id } } } } },
          { course: { departments: { some: { department: { college: { deanId: me.id } } } } } },
          { course: { departments: { some: { department: { college: { university: { presidentId: me.id } } } } } } },
        ],
      };

// End of class average: the mean of the students' grades. While a classroom is
// open, students with no exam attempts have no grade yet and are left out.
export function classAverage(averages: (number | null)[]) {
  const scored = averages.filter((a): a is number => a !== null);
  return scored.length > 0 ? scored.reduce((a, b) => a + b, 0) / scored.length : null;
}

// Students this person may register to a classroom and are not yet in it. The
// Admin may register any Student; a Teacher the Students they created and the
// ones who already have the course.
export function registrable(me: Person, classroom: { id: number; courseId: number }) {
  return prisma.learner.findMany({
    where: {
      role: "LEARNER",
      classroomSeats: { none: { classroomId: classroom.id } },
      ...(me.role === "ADMIN"
        ? {}
        : { OR: [{ createdById: me.id }, { enrollments: { some: { courseId: classroom.courseId } } }] }),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });
}

// Of these students, the ones whose course access came from a classroom and who
// sit in no other classroom for the course. Called before their seat is removed,
// so that access the classroom gave can be withdrawn with it.
export async function accessToWithdraw(classroom: { id: number; courseId: number }, learnerIds: number[]) {
  if (learnerIds.length === 0) return [];
  const [granted, elsewhere] = await Promise.all([
    prisma.classroomStudent.findMany({
      where: { classroomId: classroom.id, learnerId: { in: learnerIds }, grantedAccess: true },
      select: { learnerId: true },
    }),
    prisma.classroomStudent.findMany({
      where: {
        learnerId: { in: learnerIds },
        classroomId: { not: classroom.id },
        classroom: { courseId: classroom.courseId },
      },
      select: { learnerId: true },
    }),
  ]);
  const kept = new Set(elsewhere.map((s) => s.learnerId));
  return granted.map((s) => s.learnerId).filter((id) => !kept.has(id));
}

// A closed classroom freezes its course's exams for its students: they keep the
// lessons but can no longer start an exam. Returns the classroom that froze the
// course for this person, or null when they may sit its exams. A student who is
// also in an open classroom for the same course is not frozen, and neither is
// anyone who has the course without a classroom.
export async function examFreeze(person: Person, courseId: number) {
  if (person.role !== "LEARNER") return null;
  const seats = await prisma.classroomStudent.findMany({
    where: { learnerId: person.id, classroom: { courseId } },
    select: { classroom: { select: { name: true, status: true, closedAt: true } } },
  });
  if (seats.length === 0 || seats.some((s) => s.classroom.status === "OPEN")) return null;
  const closed = seats
    .map((s) => s.classroom)
    .sort((a, b) => (b.closedAt?.getTime() ?? 0) - (a.closedAt?.getTime() ?? 0))[0];
  return { name: closed.name, closedAt: closed.closedAt };
}

// The classrooms a student sits in for a course, open ones first, for the note
// on their course page. Staff are not students of a classroom and get none.
export async function myClassrooms(person: Person, courseId: number) {
  if (person.role !== "LEARNER") return [];
  const seats = await prisma.classroomStudent.findMany({
    where: { learnerId: person.id, classroom: { courseId } },
    orderBy: [{ classroom: { status: "asc" } }, { classroom: { startDate: "desc" } }],
    select: {
      finalAverage: true,
      announcementsSeenAt: true,
      classroom: {
        select: {
          announcements: { select: { createdAt: true } },
          forumThreads: {
            select: { lastPostAt: true, posts: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { authorId: true } } },
          },
          forumVisits: { where: { learnerId: person.id }, select: { seenAt: true } },
          id: true,
          code: true,
          name: true,
          status: true,
          startDate: true,
          endDate: true,
          closedAt: true,
          teacher: { select: { name: true } },
        },
      },
    },
  });
  return seats.map(({ classroom: { announcements, forumThreads, forumVisits, ...c }, ...s }) => ({
    // Forum threads with someone else's post since the student last opened the forum.
    newThreads: forumThreads.filter(
      (t) => t.posts[0]?.authorId !== person.id && (!forumVisits[0] || t.lastPostAt > forumVisits[0].seenAt)
    ).length,
    ...c,
    teacher: c.teacher.name,
    finalAverage: s.finalAverage,
    // Announcements posted since the student last opened the classroom's announcements page.
    newAnnouncements: announcements.filter((a) => !s.announcementsSeenAt || a.createdAt > s.announcementsSeenAt).length,
  }));
}

// Where an open classroom stands against its dates today, in words.
export function timingText(start: Date, end: Date, today = new Date()) {
  const now = parseDay(dayText(today))!;
  const days = (to: Date) => Math.round((to.getTime() - now.getTime()) / DAY_MS);
  const count = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  if (now < start) return `starts in ${count(days(start))}`;
  if (now > end) return "end date has passed";
  return days(end) === 0 ? "ends today" : `${count(days(end))} left`;
}
