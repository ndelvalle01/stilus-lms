import { prisma } from "./db";
import { licenceScope } from "./org";
import { catalogEntry } from "./books";
import { can } from "./entitlements";
import { gradebook } from "./gradebook";

// Departments. A department groups courses; a classroom belongs to the
// department of its course. Results roll up from students to classrooms, to
// courses, to departments, and every student counts equally at each level:
// a course's average is the mean of all its students' grades, not the mean of
// its classroom averages. Final results (closed classrooms, the grades saved at
// closing) and results in progress (open classrooms, grades so far) are kept apart.

type Person = { id: number; role: unknown };

// The departments within a person's reach as head, as dean of the college, or
// as president of the college's university.
const reach = (me: Person) => [
  { headId: me.id },
  { college: { deanId: me.id } },
  { college: { university: { presidentId: me.id } } },
];

// A Prisma "where" for the departments a person may see: every department for
// anyone whose role has Read on Departments (the Admin by default), otherwise
// the departments they head and the departments of a college they are dean of
// or of a university they are president of.
export async function visibleDepartments(me: Person) {
  return (await can(me, "department", "read")) ? {} : { OR: reach(me) };
}

// Whether a person has any department to look at as its head or as the dean of its college.
export const headsAny = async (me: Person) =>
  (await prisma.department.count({ where: { OR: reach(me) } })) > 0;

export type Tally = {
  classrooms: number;
  students: number; // on the rosters
  graded: number; // students with a grade
  passing: number; // graded students at or above their course's pass mark
  average: number | null; // mean of the graded students' grades
};

type Mark = { grade: number; pass: boolean };

function tally(classrooms: number, students: number, marks: Mark[]): Tally {
  return {
    classrooms,
    students,
    graded: marks.length,
    passing: marks.filter((m) => m.pass).length,
    average: marks.length > 0 ? marks.reduce((n, m) => n + m.grade, 0) / marks.length : null,
  };
}

export type ClassroomLine = {
  id: number;
  code: string | null;
  name: string;
  status: "OPEN" | "CLOSED";
  teacher: string;
  startDate: Date;
  endDate: Date;
  size: number;
  average: number | null;
  courseTitle: string;
};

export type CourseLine = {
  id: number;
  slug: string;
  title: string;
  passMark: number;
  final: Tally; // closed classrooms
  progress: Tally; // open classrooms
  classrooms: ClassroomLine[];
};

export type DepartmentLine = {
  id: number;
  name: string;
  head: { id: number; name: string } | null;
  college: { id: number; name: string } | null;
  courses: CourseLine[];
  final: Tally;
  progress: Tally;
};

// The roll-up for the departments matched by "where", in name order. A course
// is shared by every organization, so its classrooms are narrowed to `org` here.
export async function departmentRollup(org: number, where: object = {}): Promise<DepartmentLine[]> {
  const departments = await prisma.department.findMany({
    where,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      head: { select: { id: true, name: true } },
      college: { select: { id: true, name: true } },
      courses: {
        where: await licenceScope(),
        orderBy: { course: { title: "asc" } },
        select: {
          course: {
            select: {
              id: true,
              slug: true,
              title: true,
              passMark: true,
              classrooms: {
                where: { organizationId: org },
                orderBy: [{ startDate: "desc" }, { id: "desc" }],
                select: {
                  id: true,
                  code: true,
                  name: true,
                  status: true,
                  startDate: true,
                  endDate: true,
                  closedAt: true,
                  finalClassSize: true,
                  classAverage: true,
                  teacher: { select: { name: true } },
                  students: {
                    select: { finalAverage: true, learner: { select: { id: true, name: true, email: true } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  return Promise.all(
    departments.map(async (d): Promise<DepartmentLine> => {
      const courses = await Promise.all(
        d.courses.map(async ({ course: c }) => {
          const finalMarks: Mark[] = [];
          const liveMarks: Mark[] = [];
          let finalSeats = 0;
          let liveSeats = 0;
          const mark = (grade: number): Mark => ({ grade, pass: grade >= c.passMark });
          const classrooms = await Promise.all(
            c.classrooms.map(async (r): Promise<ClassroomLine> => {
              let grades: number[];
              if (r.status === "CLOSED") {
                grades = r.students.map((s) => s.finalAverage).filter((g): g is number => g !== null);
                finalSeats += r.finalClassSize ?? r.students.length;
                finalMarks.push(...grades.map(mark));
              } else {
                const book = await gradebook({ id: r.id, course: c }, r.students.map((s) => s.learner));
                grades = book.rows.map((row) => row.grade).filter((g): g is number => g !== null);
                liveSeats += r.students.length;
                liveMarks.push(...grades.map(mark));
              }
              return {
                id: r.id,
                code: r.code,
                name: r.name,
                status: r.status,
                teacher: r.teacher.name,
                startDate: r.startDate,
                endDate: r.endDate,
                size: r.status === "CLOSED" ? (r.finalClassSize ?? r.students.length) : r.students.length,
                average:
                  r.status === "CLOSED"
                    ? r.classAverage
                    : grades.length > 0
                      ? grades.reduce((a, b) => a + b, 0) / grades.length
                      : null,
                courseTitle: c.title,
              };
            })
          );
          const closed = classrooms.filter((r) => r.status === "CLOSED").length;
          return {
            line: {
              id: c.id,
              slug: c.slug,
              title: c.title,
              passMark: c.passMark,
              final: tally(closed, finalSeats, finalMarks),
              progress: tally(classrooms.length - closed, liveSeats, liveMarks),
              classrooms,
            } satisfies CourseLine,
            finalMarks,
            liveMarks,
          };
        })
      );
      const lines = courses.map((c) => c.line);
      const sum = (pick: (c: CourseLine) => number) => lines.reduce((n, c) => n + pick(c), 0);
      return {
        id: d.id,
        name: d.name,
        head: d.head,
        college: d.college,
        courses: lines,
        final: tally(sum((c) => c.final.classrooms), sum((c) => c.final.students), courses.flatMap((c) => c.finalMarks)),
        progress: tally(sum((c) => c.progress.classrooms), sum((c) => c.progress.students), courses.flatMap((c) => c.liveMarks)),
      };
    })
  );
}

// Creates a department for each Course Library subject that has courses and
// places every course that has no department yet. Safe to run again: existing
// departments and courses already placed are left alone.
export async function setUpFromSubjects(org: number) {
  const unplaced = await prisma.course.findMany({
    where: { departments: { none: { organizationId: org } } },
    select: { id: true, slug: true },
  });
  let created = 0;
  let placed = 0;
  const bySubject = new Map<string, number[]>();
  for (const c of unplaced) {
    const subject = catalogEntry(c.slug)?.subject;
    if (subject) bySubject.set(subject, [...(bySubject.get(subject) ?? []), c.id]);
  }
  for (const [subject, courseIds] of bySubject) {
    const name = `${subject} Department`;
    let department = await prisma.department.findFirst({ where: { name, organizationId: org }, select: { id: true } });
    if (!department) {
      department = await prisma.department.create({ data: { name, organizationId: org }, select: { id: true } });
      created++;
    }
    const departmentId = department.id;
    await prisma.departmentCourse.createMany({
      data: courseIds.map((courseId) => ({ departmentId, courseId, organizationId: org })),
      skipDuplicates: true,
    });
    placed += courseIds.length;
  }
  return { created, placed, unknown: unplaced.length - placed };
}
