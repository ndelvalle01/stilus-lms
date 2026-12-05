import { prisma } from "./db";
import { can } from "./entitlements";
import { collegeRollup, combine, type CollegeLine } from "./colleges";
import type { Tally } from "./departments";

// Universities. A university groups colleges and is the top of the roll-up:
// students, classrooms, courses, departments, colleges, university. There can
// be more than one. Every student still counts equally, so a university's
// average is the mean of all the grades in its colleges, and final and
// in-progress figures stay apart.

type Person = { id: number; role: unknown };

// A Prisma "where" for the universities a person may see: every university for
// anyone whose role has Read on Universities (the Admin by default), otherwise
// the universities they are president of.
export async function visibleUniversities(me: Person) {
  return (await can(me, "university", "read")) ? {} : { presidentId: me.id };
}

export const presidentOfAny = async (me: Person) => (await prisma.university.count({ where: { presidentId: me.id } })) > 0;

export type UniversityLine = {
  id: number;
  name: string;
  president: { id: number; name: string } | null;
  colleges: CollegeLine[];
  departments: number;
  courses: number;
  final: Tally; // closed classrooms
  progress: Tally; // open classrooms
};

// The roll-up for the universities matched by "where", in name order.
export async function universityRollup(org: number, where: object = {}): Promise<UniversityLine[]> {
  const universities = await prisma.university.findMany({
    where,
    orderBy: { name: "asc" },
    select: { id: true, name: true, president: { select: { id: true, name: true } } },
  });
  if (universities.length === 0) return [];
  const colleges = await collegeRollup(org, { universityId: { in: universities.map((u) => u.id) } });
  return universities.map((u) => {
    const mine = colleges.filter((c) => c.university?.id === u.id);
    return {
      id: u.id,
      name: u.name,
      president: u.president,
      colleges: mine,
      departments: mine.reduce((n, c) => n + c.departments.length, 0),
      courses: mine.reduce((n, c) => n + c.courses, 0),
      final: combine(mine.map((c) => c.final)),
      progress: combine(mine.map((c) => c.progress)),
    };
  });
}
