import { prisma } from "./db";
import { can } from "./entitlements";
import { visibleClassrooms } from "./classrooms";
import { headsAny, visibleDepartments } from "./departments";
import { deanOfAny, visibleColleges } from "./colleges";
import { presidentOfAny, visibleUniversities } from "./universities";

// "Campus" is the parent of the four pages that describe how teaching is
// organised: universities hold colleges, colleges hold departments, departments
// hold courses, and classrooms run a course for a group of students.

type Person = { id: number; role: unknown };

export const CAMPUS = { href: "/campus", label: "Campus" } as const;

export type CampusLink = { id: "universities" | "colleges" | "departments" | "classrooms"; href: string; label: string; note: string };

const LEVELS: CampusLink[] = [
  { id: "universities", href: "/universities", label: "Universities", note: "The top of the roll-up. Each university groups two or more related colleges." },
  { id: "colleges", href: "/colleges", label: "Colleges", note: "Related departments grouped together, such as every business and management department." },
  { id: "departments", href: "/departments", label: "Departments", note: "Courses grouped by subject, each with its own results." },
  { id: "classrooms", href: "/classrooms", label: "Classrooms", note: "A teacher, one course and its students, with dates, a gradebook and a final average." },
];

// The Campus pages this person may open, largest unit first. The rules are the
// same ones each page applies itself: Read on the resource, or being the head,
// dean or president of something the page shows.
export async function campusLinks(me: Person): Promise<CampusLink[]> {
  const [universities, colleges, departments, classrooms] = await Promise.all([
    can(me, "university", "read").then((all) => all || presidentOfAny(me)),
    can(me, "college", "read").then((all) => all || deanOfAny(me)),
    can(me, "department", "read").then((all) => all || headsAny(me)),
    can(me, "classroom", "read"),
  ]);
  const open = { universities, colleges, departments, classrooms };
  return LEVELS.filter((level) => open[level.id]);
}

// How many of each this person can see, for the Campus page's cards.
export async function campusCounts(me: Person, links: CampusLink[]) {
  const wanted = new Set(links.map((l) => l.id));
  const [universities, colleges, departments, classrooms, openClassrooms] = await Promise.all([
    wanted.has("universities") ? prisma.university.count({ where: await visibleUniversities(me) }) : 0,
    wanted.has("colleges") ? prisma.college.count({ where: await visibleColleges(me) }) : 0,
    wanted.has("departments") ? prisma.department.count({ where: await visibleDepartments(me) }) : 0,
    wanted.has("classrooms") ? prisma.classroom.count({ where: visibleClassrooms(me) }) : 0,
    wanted.has("classrooms") ? prisma.classroom.count({ where: { AND: [visibleClassrooms(me), { status: "OPEN" }] } }) : 0,
  ]);
  return { universities, colleges, departments, classrooms, openClassrooms };
}
