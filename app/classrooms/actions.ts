"use server";

import { MAX_CODE, cleanCode, nextCode } from "@/lib/classroom-ids";
import { redirect } from "next/navigation";
import { prisma, system } from "@/lib/db";
import { MIN_PASSWORD, hashPassword, requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { mayOpenCourse } from "@/lib/access";
import {
  MAX_WEEKS,
  accessToWithdraw,
  classAverage,
  endFromWeeks,
  ownClassrooms,
  parseDay,
  registrable,
} from "@/lib/classrooms";
import { MAX_WEIGHT, gradebook } from "@/lib/gradebook";
import { parseRoster } from "@/lib/csv";
import { randomInt } from "node:crypto";
import { refresh } from "next/cache";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
const CODE_RULE = `A classroom ID may use letters, digits, hyphens and full stops, up to ${MAX_CODE} characters.`;

// Returns to a page with a message shown at the top.
function done(path: string, kind: "ok" | "error", message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

// The name and dates on a classroom form. The end date may be typed, or left
// blank and worked out from a number of weeks. Returns a message when something is wrong.
function details(formData: FormData) {
  const name = text(formData.get("name"), 120);
  if (!name) return "Give the classroom a name.";
  const startDate = parseDay(formData.get("startDate"));
  if (!startDate) return "Enter a start date.";
  let endDate = parseDay(formData.get("endDate"));
  if (!endDate) {
    if (text(formData.get("endDate"), 20)) return "The end date is not a valid date.";
    const weeks = Number(formData.get("weeks"));
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS)
      return `Enter an end date, or a duration of 1 to ${MAX_WEEKS} weeks.`;
    endDate = endFromWeeks(startDate, weeks);
  }
  if (endDate < startDate) return "The end date cannot be before the start date.";
  return { name, startDate, endDate };
}

// Opens a classroom for one of the person's courses. Whoever creates it teaches it.
export async function createClassroom(formData: FormData) {
  const me = await requireLearner();
  if (!(await can(me, "classroom", "create"))) done("/classrooms", "error", "Your role does not allow creating classrooms.");
  const courseId = Number(formData.get("courseId"));
  const course = Number.isInteger(courseId)
    ? await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, slug: true } })
    : null;
  if (!course) done("/classrooms", "error", "Choose a course.");
  if (!(await mayOpenCourse(me, course.id))) done("/classrooms", "error", "That course is not assigned to you.");
  const d = details(formData);
  if (typeof d === "string") done("/classrooms", "error", d);
  // A typed ID is used as it is; a blank box gets the next free one for the course and start month.
  const typed = text(formData.get("code"), 40);
  const code = typed ? cleanCode(typed) : await nextCode(course, d.startDate);
  if (!code) done("/classrooms", "error", CODE_RULE);
  if (await prisma.classroom.findFirst({ where: { code }, select: { id: true } }))
    done("/classrooms", "error", `Another classroom already has the ID ${code}. Choose a different one, or leave the box blank.`);
  const classroom = await prisma.classroom.create({ data: { ...d, code, courseId: course.id, teacherId: me.id, organizationId: me.organizationId } });
  done(`/classrooms/${classroom.id}`, "ok", `Classroom ${code} created. Register its students below.`);
}

// The signed-in person and one of their classrooms, checked against what their
// role allows. Stops with a message when the action is not allowed.
async function gate(formData: FormData, action: Action, needs: "open" | "closed" | "any" = "open") {
  const me = await requireLearner();
  const id = Number(formData.get("classroomId"));
  const classroom = Number.isInteger(id)
    ? await prisma.classroom.findFirst({
        where: { id, ...ownClassrooms(me) },
        include: { course: { select: { id: true, title: true, passMark: true } } },
      })
    : null;
  if (!classroom) redirect("/classrooms");
  const path = `/classrooms/${classroom.id}`;
  if (!(await can(me, "classroom", action))) done(path, "error", "Your role does not allow that.");
  if (needs === "open" && classroom.status !== "OPEN")
    done(path, "error", "This classroom is closed, so it can no longer be changed.");
  if (needs === "closed" && classroom.status !== "CLOSED") done(path, "error", "This classroom is not closed.");
  return { me, classroom, path };
}

export async function updateClassroom(formData: FormData) {
  const { classroom, path } = await gate(formData, "update");
  const d = details(formData);
  if (typeof d === "string") done(path, "error", d);
  // The ID stays as it is unless a different one is typed. A classroom from before IDs existed is given one.
  const typed = text(formData.get("code"), 40);
  let code = classroom.code;
  if (typed && typed.toUpperCase() !== code) {
    code = cleanCode(typed);
    if (!code) done(path, "error", CODE_RULE);
    const clash = await prisma.classroom.findFirst({ where: { code }, select: { id: true } });
    if (clash && clash.id !== classroom.id) done(path, "error", `Another classroom already has the ID ${code}.`);
  }
  if (!code) {
    const course = await prisma.course.findUniqueOrThrow({ where: { id: classroom.courseId }, select: { slug: true } });
    code = await nextCode(course, d.startDate);
  }
  await prisma.classroom.update({ where: { id: classroom.id }, data: { ...d, code } });
  done(path, "ok", "Classroom details saved.");
}

// Puts students on the roster, assigning the course to any who do not have it yet.
async function seat(classroom: { id: number; courseId: number }, learnerIds: number[]) {
  const have = await prisma.enrollment.findMany({
    where: { courseId: classroom.courseId, learnerId: { in: learnerIds } },
    select: { learnerId: true },
  });
  const has = new Set(have.map((e) => e.learnerId));
  const fresh = learnerIds.filter((id) => !has.has(id));
  await prisma.$transaction([
    prisma.enrollment.createMany({
      data: fresh.map((learnerId) => ({ learnerId, courseId: classroom.courseId })),
      skipDuplicates: true,
    }),
    prisma.classroomStudent.createMany({
      data: learnerIds.map((learnerId) => ({
        classroomId: classroom.id,
        learnerId,
        grantedAccess: !has.has(learnerId),
      })),
      skipDuplicates: true,
    }),
  ]);
  return fresh.length;
}

// Registers the students ticked on the classroom page.
export async function registerStudents(formData: FormData) {
  const { me, classroom, path } = await gate(formData, "assign");
  if (!(await mayOpenCourse(me, classroom.courseId))) done(path, "error", "This course is no longer assigned to you.");
  const allowed = (await registrable(me, classroom)).map((s) => s.id);
  const ticked = formData.getAll("student").map(Number);
  const chosen = allowed.filter((id) => ticked.includes(id));
  if (chosen.length === 0) done(path, "error", "Tick at least one student to register.");
  const fresh = await seat(classroom, chosen);
  done(
    path,
    "ok",
    `Registered ${chosen.length} ${chosen.length === 1 ? "student" : "students"}.` +
      (fresh > 0 ? ` ${fresh} ${fresh === 1 ? "was" : "were"} also given the course.` : "")
  );
}

// Creates a Student account and registers it to the classroom in one step.
export async function createStudent(formData: FormData) {
  const { me, classroom, path } = await gate(formData, "assign");
  if (!(await can(me, "user", "create"))) done(path, "error", "Your role does not allow creating accounts.");
  if (!(await mayOpenCourse(me, classroom.courseId))) done(path, "error", "This course is no longer assigned to you.");
  const name = text(formData.get("name"), 120);
  const email = text(formData.get("email"), 200).toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!name || !email.includes("@")) done(path, "error", "Enter a name and a valid email address.");
  if (password.length < MIN_PASSWORD) done(path, "error", `The password needs at least ${MIN_PASSWORD} characters.`);
  if (await prisma.learner.findUnique({ where: { email }, select: { id: true } }))
    done(path, "error", "An account with that email already exists. Register it from the list instead.");
  // An email address names one account on the whole site, so it may be taken by an account elsewhere.
  if (await system.learner.findUnique({ where: { email }, select: { id: true } }))
    done(path, "error", "That email address already belongs to an account outside your organization.");
  const account = await prisma.learner.create({
    data: {
      name,
      email,
      role: "LEARNER",
      passwordHash: await hashPassword(password),
      mustChangePassword: true, // they choose their own at first sign-in
      createdById: me.id,
      organizationId: me.organizationId,
    },
  });
  await seat(classroom, [account.id]);
  done(
    path,
    "ok",
    `Created ${name} and registered them. Give them their email and starting password; they will be asked to choose their own at first sign-in.`
  );
}

// Takes a student off the roster. Course access that came from this classroom goes with it.
export async function removeStudent(formData: FormData) {
  const { classroom, path } = await gate(formData, "assign");
  const learnerId = Number(formData.get("learnerId"));
  const row = Number.isInteger(learnerId)
    ? await prisma.classroomStudent.findUnique({
        where: { classroomId_learnerId: { classroomId: classroom.id, learnerId } },
        select: { id: true, learner: { select: { name: true } } },
      })
    : null;
  if (!row) done(path, "error", "That student is not in this classroom.");
  const withdraw = await accessToWithdraw(classroom, [learnerId]);
  await prisma.$transaction([
    prisma.classroomStudent.delete({ where: { id: row.id } }),
    prisma.enrollment.deleteMany({ where: { courseId: classroom.courseId, learnerId: { in: withdraw } } }),
  ]);
  done(
    path,
    "ok",
    `Removed ${row.learner.name} from the classroom.` +
      (withdraw.length > 0 ? " The course access this classroom gave them was withdrawn." : " They keep the course, which was assigned separately.")
  );
}

// Closes the classroom: saves the final class size, each student's end of course
// average (their gradebook grade, with untaken exams counted as zero) and the end
// of class average. From then on its students can read the course but can no
// longer start its exams.
export async function closeClassroom(formData: FormData) {
  const { me, classroom, path } = await gate(formData, "update");
  if (formData.get("confirm") !== "on") done(path, "error", "Tick the box to confirm before closing.");
  const seats = await prisma.classroomStudent.findMany({
    where: { classroomId: classroom.id },
    select: { id: true, learnerId: true, learner: { select: { id: true, name: true, email: true } } },
  });
  if (seats.length === 0) done(path, "error", "A classroom with no students cannot be closed. Delete it instead.");
  // Work a student has handed in must be graded first, or closing would leave it out of their final grade.
  const ungraded = await prisma.assignmentWork.count({
    where: {
      assignment: { classroomId: classroom.id },
      learnerId: { in: seats.map((s) => s.learnerId) },
      submittedAt: { not: null },
      score: null,
    },
  });
  if (ungraded > 0)
    done(
      path,
      "error",
      `${ungraded} ${ungraded === 1 ? "piece of handed-in work is" : "pieces of handed-in work are"} still waiting for a grade. Grade them on the Assignments page before closing.`
    );
  const book = await gradebook(classroom, seats.map((s) => s.learner));
  const finals = seats.map((s) => {
    const row = book.rows.find((r) => r.learnerId === s.learnerId);
    return { id: s.id, average: row?.finalGrade ?? null, examsTaken: row?.examsTaken ?? 0, examsPassed: row?.examsPassed ?? 0 };
  });
  const average = classAverage(finals.map((f) => f.average));
  await prisma.$transaction([
    ...finals.map((f) =>
      prisma.classroomStudent.update({
        where: { id: f.id },
        data: { finalAverage: f.average, finalExamsTaken: f.examsTaken, finalExamsPassed: f.examsPassed },
      })
    ),
    prisma.classroom.update({
      where: { id: classroom.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedById: me.id,
        finalClassSize: seats.length,
        classAverage: average,
      },
    }),
  ]);
  done(
    path,
    "ok",
    `Classroom closed with ${seats.length} ${seats.length === 1 ? "student" : "students"}` +
      (average === null ? "; the course has no counted exams, so there is no class average." : ` and a class average of ${average.toFixed(1)}%.`)
  );
}

// Reopens a closed classroom and discards its saved results. Admin only.
export async function reopenClassroom(formData: FormData) {
  const { me, classroom, path } = await gate(formData, "update", "closed");
  if (me.role !== "ADMIN") done(path, "error", "Only the Admin can reopen a closed classroom.");
  await prisma.$transaction([
    prisma.classroomStudent.updateMany({
      where: { classroomId: classroom.id },
      data: { finalAverage: null, finalExamsTaken: null, finalExamsPassed: null },
    }),
    prisma.classroom.update({
      where: { id: classroom.id },
      data: { status: "OPEN", closedAt: null, closedById: null, finalClassSize: null, classAverage: null },
    }),
  ]);
  done(path, "ok", "Classroom reopened. Its saved results were discarded and its students can take exams again.");
}

// Deletes an open classroom, for one made by mistake. A closed classroom is a record and stays.
export async function deleteClassroom(formData: FormData) {
  const { classroom, path } = await gate(formData, "delete");
  if (formData.get("confirm") !== "on") done(path, "error", "Tick the box to confirm before deleting.");
  const seats = await prisma.classroomStudent.findMany({
    where: { classroomId: classroom.id },
    select: { learnerId: true },
  });
  const withdraw = await accessToWithdraw(classroom, seats.map((s) => s.learnerId));
  await prisma.$transaction([
    prisma.enrollment.deleteMany({ where: { courseId: classroom.courseId, learnerId: { in: withdraw } } }),
    prisma.classroom.delete({ where: { id: classroom.id } }),
  ]);
  done("/classrooms", "ok", `Deleted the classroom "${classroom.name}".`);
}

// Saves how much each exam counts toward the grade in this classroom.
export async function setWeights(formData: FormData) {
  const { classroom } = await gate(formData, "update");
  const path = `/classrooms/${classroom.id}/gradebook`;
  const exams = await prisma.assessment.findMany({
    where: { kind: "EXAM", status: "PUBLISHED", module: { courseId: classroom.courseId } },
    select: { id: true },
  });
  const rows: { assessmentId: number; weight: number }[] = [];
  for (const e of exams) {
    const raw = formData.get(`weight-${e.id}`);
    if (raw === null) continue;
    const weight = Number(raw);
    if (!Number.isFinite(weight) || weight < 0 || weight > MAX_WEIGHT)
      done(path, "error", `Each weight must be a number from 0 to ${MAX_WEIGHT}.`);
    rows.push({ assessmentId: e.id, weight: Math.round(weight * 100) / 100 });
  }
  // Assignments carry their own weight; the same form can change them.
  const assignments = await prisma.assignment.findMany({ where: { classroomId: classroom.id }, select: { id: true, weight: true } });
  const work: { id: number; weight: number }[] = [];
  for (const a of assignments) {
    const raw = formData.get(`aweight-${a.id}`);
    const weight = raw === null ? a.weight : Number(raw);
    if (!Number.isFinite(weight) || weight < 0 || weight > MAX_WEIGHT)
      done(path, "error", `Each weight must be a number from 0 to ${MAX_WEIGHT}.`);
    work.push({ id: a.id, weight: Math.round(weight * 100) / 100 });
  }
  if (rows.length + work.length > 0 && [...rows, ...work].every((r) => r.weight === 0))
    done(path, "error", "At least one exam or assignment must count toward the grade.");
  await prisma.$transaction([
    ...rows.map((r) =>
      prisma.classroomExamWeight.upsert({
        where: { classroomId_assessmentId: { classroomId: classroom.id, assessmentId: r.assessmentId } },
        create: { classroomId: classroom.id, ...r },
        update: { weight: r.weight },
      })
    ),
    ...work.map((a) => prisma.assignment.update({ where: { id: a.id }, data: { weight: a.weight } })),
  ]);
  done(path, "ok", "Weights saved.");
}

const MAX_IMPORT = 500; // students in one roster file
const PASSWORD_LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no look-alikes such as l, 1, O, 0

// A random starting password that is easy to read aloud and type.
function startingPassword() {
  let out = "";
  for (let i = 0; i < 12; i++) out += PASSWORD_LETTERS[randomInt(PASSWORD_LETTERS.length)];
  return out;
}

export type ImportResult = {
  error?: string;
  created?: { name: string; email: string; password: string }[]; // shown once; passwords are not kept
  registered?: { name: string; email: string }[]; // existing accounts added to the roster
  skipped?: string[];
};

// Registers a whole roster from a CSV file of names and emails. New students get
// an account with a random starting password, returned here once so the teacher
// can hand them out; only the hashes are stored.
export async function importRoster(_previous: ImportResult, formData: FormData): Promise<ImportResult> {
  const me = await requireLearner();
  const id = Number(formData.get("classroomId"));
  const classroom = Number.isInteger(id)
    ? await prisma.classroom.findFirst({ where: { id, ...ownClassrooms(me) }, select: { id: true, courseId: true, status: true } })
    : null;
  if (!classroom) return { error: "That classroom was not found." };
  if (!(await can(me, "classroom", "assign"))) return { error: "Your role does not allow registering students." };
  if (classroom.status !== "OPEN") return { error: "This classroom is closed, so it can no longer be changed." };
  if (!(await mayOpenCourse(me, classroom.courseId))) return { error: "This course is no longer assigned to you." };

  const file = formData.get("file");
  const typed = String(formData.get("pasted") ?? "");
  const source = file instanceof File && file.size > 0 ? await file.text() : typed;
  if (!source.trim()) return { error: "Choose a CSV file or paste the roster." };
  const { students, problems } = parseRoster(source);
  if (students.length === 0) return { error: problems[0] ?? "No students were found in the file." };
  if (students.length > MAX_IMPORT) return { error: `A roster can hold at most ${MAX_IMPORT} students; this one has ${students.length}.` };

  const [existing, mayRegister, seated, mayCreate] = await Promise.all([
    prisma.learner.findMany({
      where: { email: { in: students.map((s) => s.email) } },
      select: { id: true, name: true, email: true, role: true },
    }),
    registrable(me, classroom),
    prisma.classroomStudent.findMany({ where: { classroomId: classroom.id }, select: { learnerId: true } }),
    can(me, "user", "create"),
  ]);
  const byEmail = new Map(existing.map((a) => [a.email, a]));
  // An email address names one account on the whole site. Addresses that are
  // taken by accounts outside this organization cannot be used here.
  const missing = students.map((s) => s.email).filter((email) => !byEmail.has(email));
  const elsewhere = new Set(
    missing.length > 0 ? (await system.learner.findMany({ where: { email: { in: missing } }, select: { email: true } })).map((a) => a.email) : []
  );
  const allowed = new Set(mayRegister.map((a) => a.id));
  const inClass = new Set(seated.map((s) => s.learnerId));

  const skipped = [...problems];
  const created: NonNullable<ImportResult["created"]> = [];
  const registered: NonNullable<ImportResult["registered"]> = [];
  const toSeat: number[] = [];
  for (const s of students) {
    const account = byEmail.get(s.email);
    if (!account && elsewhere.has(s.email)) {
      skipped.push(`Line ${s.line}: ${s.email} already belongs to an account outside your organization.`);
      continue;
    }
    if (!account) {
      if (!mayCreate) {
        skipped.push(`Line ${s.line}: ${s.email} has no account and your role does not allow creating accounts.`);
        continue;
      }
      const password = startingPassword();
      const made = await prisma.learner.create({
        data: {
          name: s.name,
          email: s.email,
          role: "LEARNER",
          passwordHash: await hashPassword(password),
          mustChangePassword: true,
          createdById: me.id,
          organizationId: me.organizationId,
        },
      });
      created.push({ name: s.name, email: s.email, password });
      toSeat.push(made.id);
    } else if (inClass.has(account.id)) skipped.push(`Line ${s.line}: ${s.email} is already in this classroom.`);
    else if (account.role !== "LEARNER") skipped.push(`Line ${s.line}: ${s.email} is a staff account, not a Student.`);
    else if (!allowed.has(account.id))
      skipped.push(`Line ${s.line}: ${s.email} belongs to a Student you did not create and who does not have this course. Ask the Admin to register them.`);
    else {
      registered.push({ name: account.name, email: account.email });
      toSeat.push(account.id);
    }
  }
  if (toSeat.length > 0) await seat(classroom, toSeat);
  refresh();
  return { created, registered, skipped };
}

