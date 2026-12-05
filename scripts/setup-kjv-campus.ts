import { prisma } from "../lib/db";
import { nextCode } from "../lib/classroom-ids";
import { KJV_BOOKS, KJV_COURSES, KJV_PUBLISHER, KJV_SHARED, kjvSlug } from "../lib/kjv";

// Sets the Bible courses out in the campus structure, and opens a classroom for each.
//
//   npx tsx scripts/setup-kjv-campus.ts
//
//   University   Bible Institute
//     College      Old Testament, New Testament
//       Department   The Law, Old Testament History, Wisdom and Poetry, ...
//         Course       Genesis (KJV), ...
//           Classroom    one for each course
//
// Safe to run again. It makes only what is missing: a university, college or
// department that already exists by name is used as it is; a course that has
// been placed in a department by hand is left where it is; and a course that
// already has a classroom is not given another. Everything it makes can be
// renamed, moved or deleted on the site afterwards.

const UNIVERSITY = "Bible Institute";
const DAY_MS = 86_400_000;

// Each department, the college it belongs to, and the groups of books (as lib/kjv.ts names them) it takes.
const PLAN: { college: string; department: string; groups: string[] }[] = [
  { college: "Old Testament", department: "The Law", groups: ["Law"] },
  { college: "Old Testament", department: "Old Testament History", groups: ["History"] },
  { college: "Old Testament", department: "Wisdom and Poetry", groups: ["Wisdom"] },
  { college: "Old Testament", department: "Major Prophets", groups: ["Major Prophets"] },
  { college: "Old Testament", department: "Minor Prophets", groups: ["Minor Prophets"] },
  { college: "New Testament", department: "Gospels and Acts", groups: ["Gospels", "Acts"] },
  { college: "New Testament", department: "Paul's Letters", groups: ["Paul's Letters"] },
  { college: "New Testament", department: "General Letters and Revelation", groups: ["General Letters", "Revelation"] },
];

// The department a course belongs in, from the first book it holds.
function departmentOf(slug: string) {
  const shared = KJV_SHARED.find((s) => kjvSlug(s.title) === slug);
  const book = KJV_BOOKS.find((b) => (shared ? b.name === shared.books[0] : kjvSlug(b.name) === slug));
  return PLAN.find((p) => book && p.groups.includes(book.group))?.department;
}

async function main() {
  const made = { universities: 0, colleges: 0, departments: 0, placed: 0, classrooms: 0 };
  // Everything here is made in the home organization, the one that runs the site.
  const home = await prisma.organization.findFirst({ where: { isHome: true }, select: { id: true } });
  if (!home) throw new Error("There is no home organization yet. Run `npx prisma migrate deploy` first.");
  const org = home.id;
  const admin = await prisma.learner.findFirst({ where: { role: "ADMIN", organizationId: org }, orderBy: { id: "asc" }, select: { id: true, name: true } });
  if (!admin) throw new Error("There is no Admin account to teach the classrooms. Create one with scripts/create-admin.ts first.");

  let university = await prisma.university.findFirst({ where: { name: UNIVERSITY, organizationId: org }, select: { id: true } });
  if (!university) {
    university = await prisma.university.create({ data: { name: UNIVERSITY, organizationId: org }, select: { id: true } });
    made.universities++;
  }

  const collegeIds = new Map<string, number>();
  for (const name of [...new Set(PLAN.map((p) => p.college))]) {
    let college = await prisma.college.findFirst({ where: { name, organizationId: org }, select: { id: true } });
    if (!college) {
      college = await prisma.college.create({ data: { name, universityId: university.id, organizationId: org }, select: { id: true } });
      made.colleges++;
    }
    collegeIds.set(name, college.id);
  }

  const departmentIds = new Map<string, number>();
  for (const p of PLAN) {
    let department = await prisma.department.findFirst({ where: { name: p.department, organizationId: org }, select: { id: true } });
    if (!department) {
      department = await prisma.department.create({ data: { name: p.department, collegeId: collegeIds.get(p.college)!, organizationId: org }, select: { id: true } });
      made.departments++;
    }
    departmentIds.set(p.department, department.id);
  }

  // Courses: placed unless someone has already placed them. The one department
  // they may be moved out of is "Bible Department", which the Departments page
  // makes from the Course Library's subject and which these replace.
  const general = await prisma.department.findFirst({ where: { name: "Bible Department", organizationId: org }, select: { id: true, headId: true } });
  const courses = await prisma.course.findMany({
    where: { publisher: KJV_PUBLISHER, slug: { in: KJV_COURSES.map((c) => c.slug) } },
    select: {
      id: true,
      slug: true,
      title: true,
      departments: { where: { organizationId: org }, select: { departmentId: true } },
      _count: { select: { modules: true, classrooms: { where: { organizationId: org } } } },
    },
  });
  if (courses.length === 0) throw new Error("No Bible courses were found. Run scripts/import-kjv.ts first.");
  courses.sort((a, b) => KJV_COURSES.findIndex((c) => c.slug === a.slug) - KJV_COURSES.findIndex((c) => c.slug === b.slug));

  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  for (const course of courses) {
    const department = departmentOf(course.slug);
    const filed = course.departments[0]?.departmentId ?? null;
    if (department && (filed === null || filed === general?.id)) {
      await prisma.$transaction([
        prisma.departmentCourse.deleteMany({ where: { organizationId: org, courseId: course.id } }),
        prisma.departmentCourse.create({ data: { departmentId: departmentIds.get(department)!, courseId: course.id, organizationId: org } }),
      ]);
      made.placed++;
    }
    if (course._count.classrooms === 0) {
      // One session a week: a classroom runs for as many weeks as the course has units.
      const weeks = Math.max(1, course._count.modules);
      const endDate = new Date(today.getTime() + (weeks * 7 - 1) * DAY_MS);
      const code = await nextCode(course, today);
      await prisma.classroom.create({
        data: { name: `${course.title.replace(/\s*\(KJV\)$/, "")} study`, code, courseId: course.id, teacherId: admin.id, startDate: today, endDate, organizationId: org },
      });
      made.classrooms++;
      console.log(`${code}  ${course.title}: ${weeks} ${weeks === 1 ? "week" : "weeks"}${department ? `, ${department}` : ""}`);
    }
  }

  if (general && !general.headId && (await prisma.departmentCourse.count({ where: { departmentId: general.id } })) === 0) {
    await prisma.department.delete({ where: { id: general.id } });
    console.log(`Removed the empty "Bible Department".`);
  }

  console.log(
    `Made ${made.universities} university, ${made.colleges} colleges, ${made.departments} departments and ${made.classrooms} classrooms; placed ${made.placed} courses. ` +
      `${admin.name} is the teacher of each new classroom.`
  );
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
