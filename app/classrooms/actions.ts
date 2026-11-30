"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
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
  standings,
} from "@/lib/classrooms";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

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
    ? await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } })
    : null;
  if (!course) done("/classrooms", "error", "Choose a course.");
  if (!(await mayOpenCourse(me, course.id))) done("/classrooms", "error", "That course is not assigned to you.");
  const d = details(formData);
  if (typeof d === "string") done("/classrooms", "error", d);
  const classroom = await prisma.classroom.create({ data: { ...d, courseId: course.id, teacherId: me.id } });
  done(`/classrooms/${classroom.id}`, "ok", "Classroom created. Register its students below.");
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
  await prisma.classroom.update({ where: { id: classroom.id }, data: d });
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
  if (await prisma.learner.findUnique({ where: { email } }))
    done(path, "error", "An account with that email already exists. Register it from the list instead.");
  const account = await prisma.learner.create({
    data: {
      name,
      email,
      role: "LEARNER",
      passwordHash: await hashPassword(password),
      mustChangePassword: true, // they choose their own at first sign-in
      createdById: me.id,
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
// average and the end of class average. From then on its students can read the
// course but can no longer start its exams.
export async function closeClassroom(formData: FormData) {
  const { me, classroom, path } = await gate(formData, "update");
  if (formData.get("confirm") !== "on") done(path, "error", "Tick the box to confirm before closing.");
  const seats = await prisma.classroomStudent.findMany({
    where: { classroomId: classroom.id },
    select: { id: true, learnerId: true },
  });
  if (seats.length === 0) done(path, "error", "A classroom with no students cannot be closed. Delete it instead.");
  const now = await standings(classroom.course, seats.map((s) => s.learnerId));
  const finals = seats.map((s) => ({ id: s.id, ...(now.get(s.learnerId) ?? { average: null, examsTaken: 0, examsPassed: 0 }) }));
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
      (average === null ? "; no exams were taken, so there is no class average." : ` and a class average of ${average.toFixed(1)}%.`)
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
