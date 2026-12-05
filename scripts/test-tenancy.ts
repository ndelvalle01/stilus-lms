import { prisma, system } from "../lib/db";
import { runAs, type Tenant } from "../lib/tenant";

// Proves that one organization cannot read or change another's rows.
//
//   TENANCY_TEST=1 npx tsx scripts/test-tenancy.ts
//
// It makes two test organizations with an account, classroom, department,
// college, university, reference, exam and attempt each, runs every kind of
// query as one of them against the other's rows, and then deletes everything
// it made. Run it on a test database, not the live one: the TENANCY_TEST=1
// setting is there so that it is never run by accident.

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else failures.push(name);
}
async function refused(name: string, work: () => Promise<unknown>) {
  try {
    await work();
    failures.push(`${name}: was allowed`);
  } catch {
    passed++;
  }
}

async function makeOrg(name: string, lessonId: number, moduleId: number, courseId: number) {
  const org = await system.organization.create({ data: { name } });
  const tag = `${name.toLowerCase().replace(/\W+/g, "-")}-${org.id}`;
  const person = (role: "ADMIN" | "TEACHER" | "LEARNER") =>
    system.learner.create({ data: { name: `${name} ${role}`, email: `${role.toLowerCase()}@${tag}.test`, role, organizationId: org.id } });
  const [admin, teacher, student] = [await person("ADMIN"), await person("TEACHER"), await person("LEARNER")];
  const university = await system.university.create({ data: { name: "Test University", organizationId: org.id } });
  const college = await system.college.create({ data: { name: "Test College", universityId: university.id, organizationId: org.id } });
  const department = await system.department.create({ data: { name: "Test Department", collegeId: college.id, headId: teacher.id, organizationId: org.id } });
  await system.departmentCourse.create({ data: { departmentId: department.id, courseId, organizationId: org.id } });
  const classroom = await system.classroom.create({
    data: { name: `${name} classroom`, code: "TEST-0001-01", courseId, teacherId: teacher.id, startDate: new Date(), endDate: new Date(), organizationId: org.id },
  });
  const seat = await system.classroomStudent.create({ data: { classroomId: classroom.id, learnerId: student.id } });
  await system.enrollment.create({ data: { learnerId: student.id, courseId } });
  const announcement = await system.announcement.create({ data: { classroomId: classroom.id, authorId: teacher.id, title: `${name} news`, body: "x" } });
  const thread = await system.forumThread.create({ data: { classroomId: classroom.id, authorId: teacher.id, title: `${name} thread`, lastPostAt: new Date() } });
  const post = await system.forumPost.create({ data: { threadId: thread.id, authorId: teacher.id, body: "x" } });
  const assignment = await system.assignment.create({ data: { classroomId: classroom.id, lessonId, createdById: teacher.id, title: `${name} work`, instructions: "x", dueAt: new Date(), opensAt: new Date() } });
  const reference = await system.lessonReference.create({ data: { lessonId, title: `${name} reference`, createdById: teacher.id, organizationId: org.id } });
  const exam = await system.assessment.create({
    data: {
      kind: "EXAM",
      title: `${name} exam`,
      moduleId,
      status: "PUBLISHED",
      authorId: teacher.id,
      organizationId: org.id,
      questions: { create: [{ position: 1, prompt: "?", choices: { create: [{ position: 1, text: "a", isCorrect: true }] } }] },
    },
    include: { questions: { include: { choices: true } } },
  });
  const attempt = await system.attempt.create({ data: { learnerId: student.id, assessmentId: exam.id, score: 1 } });
  const highlight = await system.highlight.create({ data: { learnerId: student.id, lessonId, page: 1, quote: `${name} secret`, startOffset: 0, endOffset: 1 } });
  return { org, admin, teacher, student, university, college, department, classroom, seat, announcement, thread, post, assignment, reference, exam, attempt, highlight };
}
type Made = Awaited<ReturnType<typeof makeOrg>>;

async function main() {
  if (process.env.TENANCY_TEST !== "1") throw new Error("Set TENANCY_TEST=1 to run this, and run it on a test database.");
  const lesson = await system.lesson.findFirst({ orderBy: { id: "asc" }, select: { id: true, moduleId: true, module: { select: { courseId: true } } } });
  if (!lesson) throw new Error("The database has no lessons. Import a book first.");
  const shared = await system.assessment.create({
    data: { kind: "EXAM", title: "Supplied exam (test)", moduleId: lesson.moduleId, status: "PUBLISHED", questions: { create: [{ position: 1, prompt: "?" }] } },
    include: { questions: true },
  });
  const a = await makeOrg("Alpha Church", lesson.id, lesson.moduleId, lesson.module.courseId);
  const b = await makeOrg("Beta Church", lesson.id, lesson.moduleId, lesson.module.courseId);
  const home = await system.organization.findFirstOrThrow({ where: { isHome: true } });
  const asA: Tenant = { kind: "org", id: a.org.id, home: false };
  const asHome: Tenant = { kind: "org", id: home.id, home: true };

  try {
    await runAs(asA, async () => {
      // Lists hold only this organization's rows.
      const names = async (rows: Promise<{ id: number }[]>, mine: number, theirs: number, label: string) => {
        const ids = (await rows).map((r) => r.id);
        check(`${label}: list has own row`, ids.includes(mine));
        check(`${label}: list lacks the other organization's row`, !ids.includes(theirs));
      };
      await names(prisma.learner.findMany({ select: { id: true } }), a.student.id, b.student.id, "accounts");
      await names(prisma.classroom.findMany({ select: { id: true } }), a.classroom.id, b.classroom.id, "classrooms");
      await names(prisma.department.findMany({ select: { id: true } }), a.department.id, b.department.id, "departments");
      await names(prisma.college.findMany({ select: { id: true } }), a.college.id, b.college.id, "colleges");
      await names(prisma.university.findMany({ select: { id: true } }), a.university.id, b.university.id, "universities");
      await names(prisma.lessonReference.findMany({ select: { id: true } }), a.reference.id, b.reference.id, "references");
      await names(prisma.assessment.findMany({ select: { id: true } }), a.exam.id, b.exam.id, "exams");
      await names(prisma.question.findMany({ select: { id: true } }), a.exam.questions[0].id, b.exam.questions[0].id, "questions");
      await names(prisma.choice.findMany({ select: { id: true } }), a.exam.questions[0].choices[0].id, b.exam.questions[0].choices[0].id, "choices");
      await names(prisma.attempt.findMany({ select: { id: true } }), a.attempt.id, b.attempt.id, "attempts");
      await names(prisma.classroomStudent.findMany({ select: { id: true } }), a.seat.id, b.seat.id, "rosters");
      await names(prisma.announcement.findMany({ select: { id: true } }), a.announcement.id, b.announcement.id, "announcements");
      await names(prisma.forumThread.findMany({ select: { id: true } }), a.thread.id, b.thread.id, "forum threads");
      await names(prisma.forumPost.findMany({ select: { id: true } }), a.post.id, b.post.id, "forum posts");
      await names(prisma.assignment.findMany({ select: { id: true } }), a.assignment.id, b.assignment.id, "assignments");
      await names(prisma.organization.findMany({ select: { id: true } }), a.org.id, b.org.id, "organizations");
      const enrolled = await prisma.enrollment.findMany({ select: { learnerId: true } });
      check("enrolments: only own people", enrolled.every((e) => e.learnerId === a.student.id));
      const marked = await prisma.highlight.findMany({ select: { id: true } });
      check("highlights: only own people", marked.length === 1 && marked[0].id === a.highlight.id);

      // Supplied exams are shared.
      check("supplied exam: readable", (await prisma.assessment.findUnique({ where: { id: shared.id } })) !== null);
      check("supplied question: readable", (await prisma.question.findUnique({ where: { id: shared.questions[0].id } })) !== null);

      // Asking for the other organization's row by its id finds nothing.
      check("account by id", (await prisma.learner.findUnique({ where: { id: b.student.id } })) === null);
      check("account by email", (await prisma.learner.findUnique({ where: { email: b.student.email } })) === null);
      check("classroom by id", (await prisma.classroom.findUnique({ where: { id: b.classroom.id } })) === null);
      check("classroom by first", (await prisma.classroom.findFirst({ where: { id: b.classroom.id } })) === null);
      check("department by id", (await prisma.department.findUnique({ where: { id: b.department.id } })) === null);
      check("college by id", (await prisma.college.findUnique({ where: { id: b.college.id } })) === null);
      check("university by id", (await prisma.university.findUnique({ where: { id: b.university.id } })) === null);
      check("exam by id", (await prisma.assessment.findUnique({ where: { id: b.exam.id } })) === null);
      check("question by id", (await prisma.question.findUnique({ where: { id: b.exam.questions[0].id } })) === null);
      check("attempt by id", (await prisma.attempt.findUnique({ where: { id: b.attempt.id } })) === null);
      check("thread by id", (await prisma.forumThread.findUnique({ where: { id: b.thread.id } })) === null);
      check("post by id", (await prisma.forumPost.findUnique({ where: { id: b.post.id } })) === null);
      check("announcement by id", (await prisma.announcement.findUnique({ where: { id: b.announcement.id } })) === null);
      check("assignment by id", (await prisma.assignment.findUnique({ where: { id: b.assignment.id } })) === null);
      check("reference by id", (await prisma.lessonReference.findUnique({ where: { id: b.reference.id } })) === null);
      check("roster seat by pair", (await prisma.classroomStudent.findUnique({ where: { classroomId_learnerId: { classroomId: b.classroom.id, learnerId: b.student.id } } })) === null);

      // Counting and grouping see only own rows.
      check("count classrooms", (await prisma.classroom.count()) === 1);
      check("count attempts on the other exam", (await prisma.attempt.count({ where: { assessmentId: b.exam.id } })) === 0);
      check("group references", (await prisma.lessonReference.groupBy({ by: ["lessonId"], _count: { _all: true } })).every((g) => g._count._all === 1));
      check("aggregate attempts", (await prisma.attempt.aggregate({ _count: { _all: true } }))._count._all === 1);
      check("same name allowed in each organization", (await prisma.department.findFirst({ where: { name: "Test Department" } }))?.id === a.department.id);
      check("same classroom ID allowed in each organization", (await prisma.classroom.findFirst({ where: { code: "TEST-0001-01" } }))?.id === a.classroom.id);

      // Changing or deleting the other organization's rows is refused or touches nothing.
      await refused("rename their classroom", () => prisma.classroom.update({ where: { id: b.classroom.id }, data: { name: "taken" } }));
      await refused("delete their department", () => prisma.department.delete({ where: { id: b.department.id } }));
      await refused("change their account", () => prisma.learner.update({ where: { id: b.student.id }, data: { name: "taken" } }));
      await refused("change their exam", () => prisma.assessment.update({ where: { id: b.exam.id }, data: { title: "taken" } }));
      await refused("change a supplied exam", () => prisma.assessment.update({ where: { id: shared.id }, data: { title: "taken" } }));
      await refused("change their question", () => prisma.question.update({ where: { id: b.exam.questions[0].id }, data: { prompt: "taken" } }));
      await refused("delete their post", () => prisma.forumPost.delete({ where: { id: b.post.id } }));
      check("update many", (await prisma.classroom.updateMany({ where: { id: b.classroom.id }, data: { name: "taken" } })).count === 0);
      check("delete many", (await prisma.lessonReference.deleteMany({ where: { id: b.reference.id } })).count === 0);
      check("delete many sessions", (await prisma.session.deleteMany({ where: { learnerId: b.student.id } })).count === 0);

      // Adding rows under the other organization's classroom, person or exam is refused.
      await refused("seat own student in their classroom", () => prisma.classroomStudent.create({ data: { classroomId: b.classroom.id, learnerId: a.student.id } }));
      await refused("seat their student in own classroom", () => prisma.classroomStudent.create({ data: { classroomId: a.classroom.id, learnerId: b.student.id } }));
      await refused("post in their thread", () => prisma.forumPost.create({ data: { threadId: b.thread.id, authorId: a.teacher.id, body: "x" } }));
      await refused("announce in their classroom", () => prisma.announcement.create({ data: { classroomId: b.classroom.id, title: "x", body: "x" } }));
      await refused("enrol their student", () => prisma.enrollment.create({ data: { learnerId: b.student.id, courseId: lesson.module.courseId } }));
      await refused("attempt their exam", () => prisma.attempt.create({ data: { learnerId: a.student.id, assessmentId: b.exam.id, score: 0 } }));
      await refused("add a question to their exam", () => prisma.question.create({ data: { assessmentId: b.exam.id, position: 9, prompt: "x" } }));
      await refused("add a question to a supplied exam", () => prisma.question.create({ data: { assessmentId: shared.id, position: 9, prompt: "x" } }));
      await refused("create a row for another organization", () => prisma.department.create({ data: { name: "x", organizationId: b.org.id } }));
      await refused("create an organization", () => prisma.organization.create({ data: { name: "x" } }));
      await refused("rename an organization", () => prisma.organization.update({ where: { id: a.org.id }, data: { name: "x" } }));

      // What this organization makes is stamped as its own.
      const made = await prisma.department.create({ data: { name: "Stamped", organizationId: a.org.id } });
      check("new row carries the organization", made.organizationId === a.org.id);
      const exam = await prisma.assessment.create({ data: { kind: "EXAM", title: "Stamped exam", moduleId: lesson.moduleId, authorId: a.teacher.id } });
      check("new exam is stamped without being told", exam.organizationId === a.org.id);
      const own = await prisma.attempt.create({ data: { learnerId: a.student.id, assessmentId: shared.id, score: 1 } });
      check("own student may attempt a supplied exam", own.id > 0);
      await prisma.attempt.delete({ where: { id: own.id } });
      await prisma.assessment.delete({ where: { id: exam.id } });
      await prisma.department.delete({ where: { id: made.id } });

      // Inside a transaction too.
      await prisma.$transaction(async (tx) => {
        check("transaction: their classroom by id", (await tx.classroom.findUnique({ where: { id: b.classroom.id } })) === null);
        check("transaction: list", (await tx.learner.findMany({ select: { id: true } })).every((p) => p.id !== b.admin.id));
      });
    });

    // Nothing was changed in the other organization.
    const after = await system.classroom.findUniqueOrThrow({ where: { id: b.classroom.id } });
    check("their classroom is untouched", after.name === b.classroom.name);
    check("their reference is still there", (await system.lessonReference.count({ where: { id: b.reference.id } })) === 1);
    check("the supplied exam is untouched", (await system.assessment.findUniqueOrThrow({ where: { id: shared.id } })).title === shared.title);

    // The home organization may change supplied exams; nobody signed in sees nothing.
    await runAs(asHome, async () => {
      const changed = await prisma.assessment.update({ where: { id: shared.id }, data: { title: "Supplied exam (test, edited)" } });
      check("home may change a supplied exam", changed.title.endsWith("edited)"));
      check("home does not see a church's classroom", (await prisma.classroom.findUnique({ where: { id: a.classroom.id } })) === null);
    });
    await runAs({ kind: "none" }, async () => {
      check("signed out: no accounts", (await prisma.learner.count()) === 0);
      check("signed out: no classrooms", (await prisma.classroom.count()) === 0);
      check("signed out: no own exams", (await prisma.assessment.count({ where: { organizationId: { not: null } } })) === 0);
      await refused("signed out: create", () => prisma.announcement.create({ data: { classroomId: a.classroom.id, title: "x", body: "x" } }));
    });
  } finally {
    for (const made of [a, b] as Made[]) {
      await system.assessment.deleteMany({ where: { organizationId: made.org.id } });
      await system.lessonReference.deleteMany({ where: { organizationId: made.org.id } });
      await system.classroom.deleteMany({ where: { organizationId: made.org.id } });
      await system.department.deleteMany({ where: { organizationId: made.org.id } });
      await system.college.deleteMany({ where: { organizationId: made.org.id } });
      await system.university.deleteMany({ where: { organizationId: made.org.id } });
      await system.learner.deleteMany({ where: { organizationId: made.org.id } });
      await system.organization.delete({ where: { id: made.org.id } });
    }
    await system.assessment.delete({ where: { id: shared.id } });
  }

  if (failures.length > 0) {
    console.error(`${failures.length} FAILED, ${passed} passed:\n  ${failures.join("\n  ")}`);
    process.exitCode = 1;
  } else console.log(`All ${passed} checks passed: one organization cannot read or change another's rows.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => system.$disconnect());
