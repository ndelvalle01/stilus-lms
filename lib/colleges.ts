import { prisma } from "./db";
import { can } from "./entitlements";
import { departmentRollup, type DepartmentLine, type Tally } from "./departments";

// Colleges. A college groups related departments, and results roll up one more
// level: students, classrooms, courses, departments, college. Every student
// still counts equally, so a college's average is the mean of all the grades
// in its departments, and final and in-progress figures stay apart.

type Person = { id: number; role: unknown };

// A Prisma "where" for the colleges a person may see: every college for anyone
// whose role has Read on Colleges (the Admin by default), otherwise the colleges
// they are dean of and the colleges of a university they are president of.
export async function visibleColleges(me: Person) {
  return (await can(me, "college", "read")) ? {} : { OR: [{ deanId: me.id }, { university: { presidentId: me.id } }] };
}

// Whether a person has any college to look at as its dean or as the president of its university.
export const deanOfAny = async (me: Person) =>
  (await prisma.college.count({ where: { OR: [{ deanId: me.id }, { university: { presidentId: me.id } }] } })) > 0;

// Adds tallies together so that every student still counts equally.
export function combine(tallies: Tally[]): Tally {
  const graded = tallies.reduce((n, t) => n + t.graded, 0);
  return {
    classrooms: tallies.reduce((n, t) => n + t.classrooms, 0),
    students: tallies.reduce((n, t) => n + t.students, 0),
    graded,
    passing: tallies.reduce((n, t) => n + t.passing, 0),
    average: graded > 0 ? tallies.reduce((n, t) => n + (t.average ?? 0) * t.graded, 0) / graded : null,
  };
}

export type CollegeLine = {
  id: number;
  name: string;
  dean: { id: number; name: string } | null;
  university: { id: number; name: string } | null;
  departments: DepartmentLine[];
  courses: number;
  final: Tally; // closed classrooms
  progress: Tally; // open classrooms
};

// The roll-up for the colleges matched by "where", in name order.
export async function collegeRollup(org: number, where: object = {}): Promise<CollegeLine[]> {
  const colleges = await prisma.college.findMany({
    where,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      dean: { select: { id: true, name: true } },
      university: { select: { id: true, name: true } },
    },
  });
  if (colleges.length === 0) return [];
  const departments = await departmentRollup(org, { collegeId: { in: colleges.map((c) => c.id) } });
  return colleges.map((c) => {
    const mine = departments.filter((d) => d.college?.id === c.id);
    return {
      id: c.id,
      name: c.name,
      dean: c.dean,
      university: c.university,
      departments: mine,
      courses: mine.reduce((n, d) => n + d.courses.length, 0),
      final: combine(mine.map((d) => d.final)),
      progress: combine(mine.map((d) => d.progress)),
    };
  });
}

// The colleges suggested for the departments that "Set up from subjects"
// creates. A department is matched by its name, so one that was renamed is left for the Admin to place.
export const SUGGESTED_COLLEGES: Record<string, string[]> = {
  "College of Business": ["Business Department", "Economics Department"],
  "College of Science and Mathematics": [
    "Science Department",
    "Physics Department",
    "Mathematics Department",
    "Computer Science Department",
  ],
  "College of Health Sciences": ["Nursing Department"],
  "College of Humanities and Social Sciences": ["Social Sciences Department", "History Department", "Philosophy Department"],
};

// Creates the suggested colleges and places every department that has no college
// yet and is named in the list above. Safe to run again: existing colleges and
// departments already placed are left alone, and a college with nothing to place is not created.
export async function setUpColleges(org: number) {
  const unplaced = await prisma.department.findMany({ where: { collegeId: null }, select: { id: true, name: true } });
  let created = 0;
  let placed = 0;
  for (const [name, members] of Object.entries(SUGGESTED_COLLEGES)) {
    const ids = unplaced.filter((d) => members.includes(d.name)).map((d) => d.id);
    if (ids.length === 0) continue;
    let college = await prisma.college.findFirst({ where: { name, organizationId: org }, select: { id: true } });
    if (!college) {
      college = await prisma.college.create({ data: { name, organizationId: org }, select: { id: true } });
      created++;
    }
    await prisma.department.updateMany({ where: { id: { in: ids } }, data: { collegeId: college.id } });
    placed += ids.length;
  }
  return { created, placed, left: unplaced.length - placed };
}
