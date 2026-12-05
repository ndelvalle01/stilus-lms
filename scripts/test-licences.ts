import { prisma, system } from "../lib/db";
import { runAs, type Tenant } from "../lib/tenant";

// Proves that a course marked non-commercial is hidden from an organization
// that has not been cleared for such courses, and shown to one that has.
//
//   TENANCY_TEST=1 npx tsx scripts/test-licences.ts
//
// It makes a test organization and a marked course with a chapter, a lesson, a
// plan and an exam, queries them both ways, and deletes what it made. Run it
// on a test database, not the live one.

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else failures.push(name);
}

async function main() {
  if (process.env.TENANCY_TEST !== "1") throw new Error("Set TENANCY_TEST=1 to run this, and run it on a test database.");
  const { courseIdsFor, mayOpenCourse, mayOpenLesson } = await import("../lib/access");
  const slug = `licence-test-${Date.now()}`;
  const org = await system.organization.create({ data: { name: `Licence test ${slug}` } });
  const course = await system.course.create({
    data: { slug, title: "Licence test course", sourceBook: "x", license: "CC BY-NC-SA 4.0", attributionUrl: "", nonCommercial: true },
  });
  const open = await system.course.findFirstOrThrow({ where: { nonCommercial: false }, select: { id: true } });
  const mod = await system.module.create({ data: { courseId: course.id, position: 1, title: "Chapter" } });
  const lesson = await system.lesson.create({ data: { moduleId: mod.id, position: 1, title: "Lesson", sourceUrl: "", content: "x" } });
  const plan = await system.lessonPlan.create({ data: { courseId: course.id, position: 1, title: "Plan", fromChapter: 1, toChapter: 1, plan: {} } });
  const exam = await system.assessment.create({ data: { kind: "EXAM", title: "Supplied", moduleId: mod.id, status: "PUBLISHED" } });
  const admin = await system.learner.create({ data: { name: "A", email: `a@${slug}.test`, role: "ADMIN", organizationId: org.id } });
  const student = await system.learner.create({ data: { name: "S", email: `s@${slug}.test`, role: "LEARNER", organizationId: org.id } });
  await system.enrollment.createMany({ data: [{ learnerId: student.id, courseId: course.id }, { learnerId: student.id, courseId: open.id }] });

  // The organization's own records for that course.
  const room = await system.classroom.create({
    data: { name: "Licence test class", courseId: course.id, teacherId: admin.id, startDate: new Date(), endDate: new Date(), organizationId: org.id },
  });
  await system.classroomStudent.create({ data: { classroomId: room.id, learnerId: student.id } });
  const news = await system.announcement.create({ data: { classroomId: room.id, authorId: admin.id, title: "News", body: "x" } });
  const attempt = await system.attempt.create({ data: { learnerId: student.id, assessmentId: exam.id, score: 1 } });
  const mark = await system.highlight.create({ data: { learnerId: student.id, lessonId: lesson.id, page: 1, quote: "quoted text", startOffset: 0, endOffset: 1 } });

  const hidden: Tenant = { kind: "org", id: org.id, home: false };
  const cleared: Tenant = { kind: "org", id: org.id, home: false, nonCommercial: true };
  try {
    for (const [label, tenant] of [["not cleared", hidden], ["signed out", { kind: "none" } as Tenant]] as const) {
      await runAs(tenant, async () => {
        check(`${label}: course by slug`, (await prisma.course.findUnique({ where: { slug } })) === null);
        check(`${label}: course by id`, (await prisma.course.findUnique({ where: { id: course.id } })) === null);
        check(`${label}: course in a list`, (await prisma.course.findMany({ where: { id: course.id } })).length === 0);
        check(`${label}: course count`, (await prisma.course.count({ where: { slug } })) === 0);
        check(`${label}: chapter`, (await prisma.module.findUnique({ where: { id: mod.id } })) === null);
        check(`${label}: chapter list`, (await prisma.module.findMany({ where: { courseId: course.id } })).length === 0);
        check(`${label}: lesson`, (await prisma.lesson.findUnique({ where: { id: lesson.id } })) === null);
        check(`${label}: lesson search`, (await prisma.lesson.findMany({ where: { title: "Lesson", moduleId: mod.id } })).length === 0);
        check(`${label}: plan`, (await prisma.lessonPlan.findUnique({ where: { id: plan.id } })) === null);
        check(`${label}: plan list`, (await prisma.lessonPlan.count({ where: { courseId: course.id } })) === 0);
        check(`${label}: exam`, (await prisma.assessment.findUnique({ where: { id: exam.id } })) === null);
        check(`${label}: exam list`, (await prisma.assessment.count({ where: { moduleId: mod.id } })) === 0);
        check(`${label}: other courses still listed`, tenant.kind === "none" || (await prisma.course.count({ where: { id: open.id } })) === 1);
      });
    }
    await runAs(hidden, async () => {
      const mine = await courseIdsFor(student);
      check("not cleared: student's courses leave it out", mine !== null && !mine.includes(course.id) && mine.includes(open.id));
      const all = await courseIdsFor(admin);
      check("not cleared: Admin's courses leave it out", all !== null && !all.includes(course.id) && all.includes(open.id));
      check("not cleared: student may not open it", !(await mayOpenCourse(student, course.id)));
      check("not cleared: Admin may not open it", !(await mayOpenCourse(admin, course.id)));
      check("not cleared: Admin may not open its lesson", !(await mayOpenLesson(admin, lesson.id)));
      check("not cleared: student still opens an allowed course", await mayOpenCourse(student, open.id));
      check("not cleared: its classroom", (await prisma.classroom.findUnique({ where: { id: room.id } })) === null);
      check("not cleared: its classroom in a list", (await prisma.classroom.count()) === 0);
      check("not cleared: the classroom's roster", (await prisma.classroomStudent.count({ where: { classroomId: room.id } })) === 0);
      check("not cleared: the classroom's announcement", (await prisma.announcement.findUnique({ where: { id: news.id } })) === null);
      check("not cleared: an attempt at its exam", (await prisma.attempt.findUnique({ where: { id: attempt.id } })) === null);
      check("not cleared: a highlight quoting its lesson", (await prisma.highlight.count({ where: { learnerId: student.id } })) === 0);
      check("not cleared: enrolments in it", (await prisma.enrollment.count({ where: { learnerId: student.id } })) === 1);
      let changed = true;
      try {
        await prisma.course.update({ where: { id: course.id }, data: { title: "changed" } });
      } catch {
        changed = false;
      }
      check("not cleared: cannot change it", !changed);
    });
    await runAs(cleared, async () => {
      check("cleared: course", (await prisma.course.findUnique({ where: { slug } })) !== null);
      check("cleared: chapter", (await prisma.module.count({ where: { courseId: course.id } })) === 1);
      check("cleared: lesson", (await prisma.lesson.findUnique({ where: { id: lesson.id } })) !== null);
      check("cleared: plan", (await prisma.lessonPlan.count({ where: { courseId: course.id } })) === 1);
      check("cleared: exam", (await prisma.assessment.findUnique({ where: { id: exam.id } })) !== null);
      check("cleared: its classroom is back", (await prisma.classroom.findUnique({ where: { id: room.id } })) !== null);
      check("cleared: the attempt is back", (await prisma.attempt.findUnique({ where: { id: attempt.id } })) !== null);
      check("cleared: the highlight is back", (await prisma.highlight.findUnique({ where: { id: mark.id } })) !== null);
      check("cleared: Admin has every course", (await courseIdsFor(admin)) === null);
      check("cleared: student has it", ((await courseIdsFor(student)) ?? []).includes(course.id));
      check("cleared: student may open it", await mayOpenCourse(student, course.id));
    });
  } finally {
    await system.classroom.deleteMany({ where: { organizationId: org.id } });
    await system.learner.deleteMany({ where: { organizationId: org.id } });
    await system.course.delete({ where: { id: course.id } }); // takes its chapter, lesson, plan and exam with it
    await system.organization.delete({ where: { id: org.id } });
  }

  if (failures.length > 0) {
    console.error(`${failures.length} FAILED, ${passed} passed:\n  ${failures.join("\n  ")}`);
    process.exitCode = 1;
  } else console.log(`All ${passed} checks passed: non-commercial courses are hidden unless the organization is cleared.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => system.$disconnect());
