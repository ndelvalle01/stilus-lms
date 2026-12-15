"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { ownClassrooms } from "@/lib/classrooms";
import { MAX_WEIGHT } from "@/lib/gradebook";
import { MAX_FEEDBACK, MAX_INSTRUCTIONS, MAX_TITLE, parseMoment } from "@/lib/assignments";
import { MAX_COMMENT, MAX_CRITERIA, parseCriterion, rubricLocked, rubricPercent } from "@/lib/rubrics";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

// Returns to a page with a message shown at the top.
function done(path: string, kind: "ok" | "error", message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

// Every change starts here: the classroom must be the person's own (or they are
// the Admin), their role must allow changing classrooms, and it must be open.
async function gate(formData: FormData, action: Action = "update") {
  const me = await requireLearner();
  const id = Number(formData.get("classroomId"));
  const classroom = Number.isInteger(id)
    ? await prisma.classroom.findFirst({
        where: { id, ...ownClassrooms(me) },
        select: { id: true, status: true, courseId: true, students: { select: { learnerId: true } } },
      })
    : null;
  if (!classroom) redirect("/classrooms");
  const list = `/classrooms/${classroom.id}/assignments`;
  if (!(await can(me, "classroom", action))) done(list, "error", "Your role does not allow that.");
  if (classroom.status !== "OPEN") done(list, "error", "This classroom is closed, so its assignments can no longer be changed.");
  return { me, classroom, list, roster: classroom.students.map((s) => s.learnerId) };
}

// The assignment named on the form, which must belong to the classroom.
async function assignmentOf(formData: FormData, classroomId: number, list: string) {
  const id = Number(formData.get("assignmentId"));
  const assignment = Number.isInteger(id)
    ? await prisma.assignment.findFirst({ where: { id, classroomId }, include: { work: { select: { learnerId: true, submittedAt: true, score: true } } } })
    : null;
  if (!assignment) done(list, "error", "That assignment no longer exists.");
  return assignment;
}

// The fields shared by the create and edit forms. Returns a message when something is wrong.
async function details(formData: FormData, courseId: number, roster: number[]) {
  const title = text(formData.get("title"), MAX_TITLE);
  if (!title) return "Give the assignment a title.";
  const instructions = text(formData.get("instructions"), MAX_INSTRUCTIONS);
  if (!instructions) return "Write what the student is asked to do.";
  const lessonId = Number(formData.get("lessonId"));
  const lesson = Number.isInteger(lessonId)
    ? await prisma.lesson.findFirst({ where: { id: lessonId, module: { courseId } }, select: { id: true } })
    : null;
  if (!lesson) return "Choose a lesson from this classroom's course.";
  const opensAt = parseMoment(formData.get("opensAt"));
  const dueAt = parseMoment(formData.get("dueAt"));
  if (!opensAt) return "Enter the date and time the assignment opens.";
  if (!dueAt) return "Enter the date and time the assignment is due.";
  if (dueAt.getTime() <= opensAt.getTime()) return "The due time must be after the time it opens.";
  const weight = Number(formData.get("weight"));
  if (!Number.isFinite(weight) || weight < 0 || weight > MAX_WEIGHT) return `The weight must be a number from 0 to ${MAX_WEIGHT}.`;
  const ticked = formData.getAll("student").map(Number);
  const students = roster.filter((id) => ticked.includes(id));
  if (students.length === 0) return "Tick at least one student to assign it to.";
  return { fields: { title, instructions, lessonId: lesson.id, opensAt, dueAt, weight: Math.round(weight * 100) / 100 }, students };
}

// Sets an assignment for the ticked students of a classroom.
export async function createAssignment(formData: FormData) {
  const { me, classroom, list, roster } = await gate(formData);
  const d = await details(formData, classroom.courseId, roster);
  if (typeof d === "string") done(list, "error", d);
  const assignment = await prisma.assignment.create({
    data: {
      ...d.fields,
      classroomId: classroom.id,
      createdById: me.id,
      work: { create: d.students.map((learnerId) => ({ learnerId })) },
    },
  });
  const set = `Assignment set for ${d.students.length} ${d.students.length === 1 ? "student" : "students"}.`;
  // Ticked "Grade with a rubric": go straight to the rubric builder.
  if (formData.get("rubric") === "on")
    redirect(`${list}/${assignment.id}?ok=${encodeURIComponent(`${set} Now add the rubric's criteria.`)}#rubric`);
  done(`${list}/${assignment.id}`, "ok", set);
}

// Changes an assignment's wording, dates, weight or who it is assigned to. A
// student who has handed in or been graded stays assigned, so no work is lost.
export async function updateAssignment(formData: FormData) {
  const { classroom, list, roster } = await gate(formData);
  const assignment = await assignmentOf(formData, classroom.id, list);
  const path = `${list}/${assignment.id}`;
  const d = await details(formData, classroom.courseId, roster);
  if (typeof d === "string") done(path, "error", d);
  const has = new Set(assignment.work.map((w) => w.learnerId));
  const started = new Set(assignment.work.filter((w) => w.submittedAt !== null || w.score !== null).map((w) => w.learnerId));
  const add = d.students.filter((id) => !has.has(id));
  const drop = [...has].filter((id) => !d.students.includes(id) && !started.has(id));
  const kept = [...has].filter((id) => !d.students.includes(id) && started.has(id)).length;
  await prisma.$transaction([
    prisma.assignment.update({ where: { id: assignment.id }, data: d.fields }),
    prisma.assignmentWork.deleteMany({ where: { assignmentId: assignment.id, learnerId: { in: drop } } }),
    prisma.assignmentWork.createMany({ data: add.map((learnerId) => ({ assignmentId: assignment.id, learnerId })), skipDuplicates: true }),
  ]);
  done(
    path,
    "ok",
    "Assignment saved." +
      (kept > 0 ? ` ${kept} ${kept === 1 ? "student stays" : "students stay"} assigned because they have already handed in work or been graded.` : "")
  );
}

export async function deleteAssignment(formData: FormData) {
  const { classroom, list } = await gate(formData, "delete");
  const assignment = await assignmentOf(formData, classroom.id, list);
  if (formData.get("confirm") !== "on") done(`${list}/${assignment.id}`, "error", "Tick the box to confirm before deleting.");
  await prisma.assignment.delete({ where: { id: assignment.id } });
  done(list, "ok", `Deleted “${assignment.title}” with its students' work and grades.`);
}

// Records the teacher's grade and any feedback for one student. Without a
// rubric the grade is a percent from 0 to 100 typed by the teacher; with one,
// the teacher picks a level for every criterion and the percent is worked out.
export async function gradeWork(formData: FormData) {
  const { me, classroom, list } = await gate(formData);
  const assignment = await assignmentOf(formData, classroom.id, list);
  const learnerId = Number(formData.get("learnerId"));
  const path = `${list}/${assignment.id}`;
  const back: (kind: "ok" | "error", message: string) => never = (kind, message) =>
    redirect(`${path}?${kind}=${encodeURIComponent(message)}#work-${learnerId}`);
  if (!assignment.work.some((w) => w.learnerId === learnerId)) back("error", "That student is not assigned this work.");
  const feedback = text(formData.get("feedback"), MAX_FEEDBACK) || null;
  const criteria = await prisma.rubricCriterion.findMany({
    where: { assignmentId: assignment.id },
    orderBy: { position: "asc" },
    select: { id: true, title: true, levels: { select: { id: true, points: true } } },
  });

  let score: number;
  let picks: { criterionId: number; levelId: number; comment: string | null }[] = [];
  if (criteria.length > 0) {
    const picked = new Map(criteria.map((c) => [c.id, Number(formData.get(`level-${c.id}`))]));
    const missing = criteria.find((c) => !c.levels.some((l) => l.id === picked.get(c.id)));
    if (missing) back("error", `Pick a level for “${missing.title}”.`);
    const percent = rubricPercent(criteria, picked);
    if (percent === null) back("error", "This rubric cannot be scored. Check that its criteria have levels worth points.");
    score = percent;
    picks = criteria.map((c) => ({
      criterionId: c.id,
      levelId: picked.get(c.id)!,
      comment: text(formData.get(`comment-${c.id}`), MAX_COMMENT) || null,
    }));
  } else {
    const raw = String(formData.get("score") ?? "").trim();
    score = Number(raw);
    if (raw === "" || !Number.isFinite(score) || score < 0 || score > 100) back("error", "The grade must be a number from 0 to 100.");
    score = Math.round(score * 10) / 10;
  }

  const where = { assignmentId_learnerId: { assignmentId: assignment.id, learnerId } };
  const work = await prisma.assignmentWork.findUniqueOrThrow({ where, select: { id: true } });
  const [row] = await prisma.$transaction([
    prisma.assignmentWork.update({
      where,
      data: { score, feedback, gradedAt: new Date(), gradedById: me.id },
      select: { learner: { select: { name: true } } },
    }),
    // A rubric grade replaces any earlier picks; a typed grade keeps none.
    prisma.rubricScore.deleteMany({ where: { workId: work.id } }),
    prisma.rubricScore.createMany({ data: picks.map((p) => ({ ...p, workId: work.id })) }),
  ]);
  back("ok", `Graded ${row.learner.name}: ${score}%.`);
}

// Adds a criterion to an assignment's rubric, or changes one, with its levels.
export async function saveCriterion(formData: FormData) {
  const { classroom, list } = await gate(formData);
  const assignment = await assignmentOf(formData, classroom.id, list);
  const path = `${list}/${assignment.id}`;
  const back: (kind: "ok" | "error", message: string) => never = (kind, message) =>
    redirect(`${path}?${kind}=${encodeURIComponent(message)}#rubric`);
  if (await rubricLocked(assignment.id))
    back("error", "Work has already been graded with this rubric, so its criteria and points can no longer change.");
  const c = parseCriterion(formData);
  if (typeof c === "string") back("error", c);
  const levels = c.levels.map((l, i) => ({ ...l, position: i + 1 }));
  const raw = formData.get("criterionId");

  if (raw) {
    const criterionId = Number(raw);
    const criterion = Number.isInteger(criterionId)
      ? await prisma.rubricCriterion.findFirst({ where: { id: criterionId, assignmentId: assignment.id }, select: { id: true } })
      : null;
    if (!criterion) back("error", "That criterion no longer exists.");
    // The levels are written afresh; picks made with the old ones, on work
    // that was returned ungraded, go with them.
    await prisma.$transaction([
      prisma.rubricLevel.deleteMany({ where: { criterionId: criterion.id } }),
      prisma.rubricCriterion.update({
        where: { id: criterion.id },
        data: { title: c.title, description: c.description, levels: { create: levels } },
      }),
    ]);
    back("ok", `Saved “${c.title}”.`);
  }

  const count = await prisma.rubricCriterion.count({ where: { assignmentId: assignment.id } });
  if (count >= MAX_CRITERIA) back("error", `A rubric can have at most ${MAX_CRITERIA} criteria.`);
  const last = await prisma.rubricCriterion.aggregate({ where: { assignmentId: assignment.id }, _max: { position: true } });
  await prisma.rubricCriterion.create({
    data: {
      assignmentId: assignment.id,
      position: (last._max.position ?? 0) + 1,
      title: c.title,
      description: c.description,
      levels: { create: levels },
    },
  });
  back("ok", count === 0 ? `Rubric started with “${c.title}”. Grades for this assignment now come from the rubric.` : `Added “${c.title}” to the rubric.`);
}

// Removes a criterion from an assignment's rubric. Removing the last one
// takes the rubric away, and grades are typed as a percent again.
export async function deleteCriterion(formData: FormData) {
  const { classroom, list } = await gate(formData);
  const assignment = await assignmentOf(formData, classroom.id, list);
  const path = `${list}/${assignment.id}`;
  const back: (kind: "ok" | "error", message: string) => never = (kind, message) =>
    redirect(`${path}?${kind}=${encodeURIComponent(message)}#rubric`);
  if (await rubricLocked(assignment.id))
    back("error", "Work has already been graded with this rubric, so its criteria can no longer be removed.");
  const criterionId = Number(formData.get("criterionId"));
  const criterion = Number.isInteger(criterionId)
    ? await prisma.rubricCriterion.findFirst({ where: { id: criterionId, assignmentId: assignment.id }, select: { id: true, title: true } })
    : null;
  if (!criterion) back("error", "That criterion no longer exists.");
  await prisma.rubricCriterion.delete({ where: { id: criterion.id } });
  const rest = await prisma.rubricCriterion.findMany({ where: { assignmentId: assignment.id }, orderBy: { position: "asc" }, select: { id: true } });
  await prisma.$transaction(rest.map((r, i) => prisma.rubricCriterion.update({ where: { id: r.id }, data: { position: i + 1 } })));
  back("ok", rest.length === 0 ? `Removed “${criterion.title}”. This assignment no longer has a rubric.` : `Removed “${criterion.title}”.`);
}

// Moves a criterion one place up or down the rubric. The order changes no grade.
export async function moveCriterion(formData: FormData) {
  const { classroom, list } = await gate(formData);
  const assignment = await assignmentOf(formData, classroom.id, list);
  const path = `${list}/${assignment.id}#rubric`;
  const criteria = await prisma.rubricCriterion.findMany({ where: { assignmentId: assignment.id }, orderBy: { position: "asc" }, select: { id: true } });
  const at = criteria.findIndex((c) => c.id === Number(formData.get("criterionId")));
  const to = at + (formData.get("direction") === "up" ? -1 : 1);
  if (at < 0 || to < 0 || to >= criteria.length) redirect(path);
  [criteria[at], criteria[to]] = [criteria[to], criteria[at]];
  await prisma.$transaction(criteria.map((c, i) => prisma.rubricCriterion.update({ where: { id: c.id }, data: { position: i + 1 } })));
  redirect(path);
}

// Takes a grade back so the student can change their answer and hand it in again. The feedback stays.
export async function returnWork(formData: FormData) {
  const { classroom, list } = await gate(formData);
  const assignment = await assignmentOf(formData, classroom.id, list);
  const learnerId = Number(formData.get("learnerId"));
  const path = `${list}/${assignment.id}`;
  if (!assignment.work.some((w) => w.learnerId === learnerId)) done(path, "error", "That student is not assigned this work.");
  const row = await prisma.assignmentWork.update({
    where: { assignmentId_learnerId: { assignmentId: assignment.id, learnerId } },
    data: { score: null, gradedAt: null, gradedById: null },
    select: { learner: { select: { name: true } } },
  });
  redirect(`${path}?ok=${encodeURIComponent(`Returned to ${row.learner.name}. They can change their answer and hand it in again.`)}#work-${learnerId}`);
}
