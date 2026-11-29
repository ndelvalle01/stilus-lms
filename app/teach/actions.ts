"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { mayOpenCourse } from "@/lib/access";
import { MAX_CHOICES, MIN_QUESTIONS, questionProblems } from "./rules";

const MAX_TEXT = 4000;
const clean = (v: FormDataEntryValue | null, max = MAX_TEXT) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const page = (examId: number, lessonId?: number | null) =>
  `/teach/exams/${examId}${lessonId ? `?lesson=${lessonId}` : ""}`;

// Sends the person back to the exam with a message shown at the top of the page.
function back(examId: number, kind: "ok" | "error", message: string, lessonId?: number | null): never {
  const sep = lessonId ? "&" : "?";
  redirect(`${page(examId, lessonId)}${sep}${kind}=${encodeURIComponent(message)}`);
}

// The signed-in person, the exam, and what they may do with it. Stops with an
// error message on the exam page when the action is not allowed.
async function gate(examId: number, action: Action) {
  const me = await requireLearner();
  const exam = await prisma.assessment.findFirst({
    where: { id: examId, kind: "EXAM", authorId: { not: null } },
    include: { module: { select: { courseId: true, lessons: { select: { id: true } } } } },
  });
  if (!exam) redirect("/teach");
  // A teacher works only on exams in courses assigned to them.
  if (!(await mayOpenCourse(me, exam.module.courseId))) redirect("/teach");
  if (!(await can(me, "exam", action))) back(examId, "error", "Your role does not allow that.");
  const isAdmin = me.role === "ADMIN";
  const isAuthor = exam.authorId === me.id;
  return { me, exam, isAdmin, isAuthor, lessonIds: exam.module.lessons.map((l) => l.id) };
}

// Only the author (or the Admin) edits an exam, and only while it is a draft.
async function editable(examId: number, action: Action = "update") {
  const g = await gate(examId, action);
  if (!g.isAuthor && !g.isAdmin) back(examId, "error", "Only the exam's author can change it.");
  if (g.exam.status !== "DRAFT") back(examId, "error", "Only a draft can be changed. Reopen the exam first.");
  return g;
}

export async function createExam(formData: FormData) {
  const me = await requireLearner();
  if (!(await can(me, "exam", "create"))) redirect("/teach");
  const moduleId = Number(formData.get("moduleId"));
  const chapter = Number.isInteger(moduleId)
    ? await prisma.module.findUnique({
        where: { id: moduleId },
        select: { id: true, position: true, title: true, courseId: true },
      })
    : null;
  if (!chapter) redirect("/teach?error=" + encodeURIComponent("Choose a course and a chapter."));
  if (!(await mayOpenCourse(me, chapter.courseId)))
    redirect("/teach?error=" + encodeURIComponent("That course is not assigned to you."));
  const minutes = Number(formData.get("timeLimit"));
  const exam = await prisma.assessment.create({
    data: {
      kind: "EXAM",
      status: "DRAFT",
      authorId: me.id,
      moduleId: chapter.id,
      title: clean(formData.get("title"), 200) || `Chapter ${chapter.position} exam: ${chapter.title}`,
      timeLimitMinutes: Number.isInteger(minutes) && minutes > 0 && minutes <= 600 ? minutes : null,
    },
  });
  redirect(page(exam.id));
}

export async function updateExamDetails(formData: FormData) {
  const examId = Number(formData.get("examId"));
  await editable(examId);
  const title = clean(formData.get("title"), 200);
  if (!title) back(examId, "error", "The exam needs a title.");
  const minutes = Number(formData.get("timeLimit"));
  await prisma.assessment.update({
    where: { id: examId },
    data: { title, timeLimitMinutes: Number.isInteger(minutes) && minutes > 0 && minutes <= 600 ? minutes : null },
  });
  back(examId, "ok", "Exam details saved.");
}

// Reads a question from the builder's form: text, up to six choices, which one is correct.
function readQuestion(formData: FormData) {
  const correct = Number(formData.get("correct"));
  const choices: { text: string; isCorrect: boolean }[] = [];
  for (let i = 1; i <= MAX_CHOICES; i++) {
    const text = clean(formData.get(`choice${i}`), 1000);
    if (text) choices.push({ text, isCorrect: i === correct });
  }
  return {
    prompt: clean(formData.get("prompt")),
    explanation: clean(formData.get("explanation")) || null,
    sourceLessonId: Number(formData.get("sourceLessonId")) || null,
    choices,
  };
}

export async function saveQuestion(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const questionId = Number(formData.get("questionId")) || null;
  const g = await editable(examId, questionId ? "update" : "create");
  const q = readQuestion(formData);
  const lessonId = q.sourceLessonId;
  if (lessonId !== null && !g.lessonIds.includes(lessonId)) back(examId, "error", "That lesson is not in this exam's chapter.");
  const problems = questionProblems(q);
  if (problems.length > 0) back(examId, "error", `The question was not saved: ${problems.join("; ")}.`, lessonId);

  const choiceRows = q.choices.map((c, i) => ({ position: i + 1, text: c.text, isCorrect: c.isCorrect }));
  if (questionId) {
    const existing = await prisma.question.findFirst({ where: { id: questionId, assessmentId: examId } });
    if (!existing) back(examId, "error", "That question is no longer in the exam.", lessonId);
    // A changed question must be verified again.
    await prisma.$transaction([
      prisma.choice.deleteMany({ where: { questionId } }),
      prisma.question.update({
        where: { id: questionId },
        data: {
          prompt: q.prompt,
          explanation: q.explanation,
          sourceLessonId: lessonId,
          verifiedById: null,
          verifiedAt: null,
          choices: { create: choiceRows },
        },
      }),
    ]);
    back(examId, "ok", "Question updated.", lessonId);
  }
  const last = await prisma.question.findFirst({
    where: { assessmentId: examId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  await prisma.question.create({
    data: {
      assessmentId: examId,
      position: (last?.position ?? 0) + 1,
      prompt: q.prompt,
      explanation: q.explanation,
      sourceLessonId: lessonId,
      choices: { create: choiceRows },
    },
  });
  back(examId, "ok", "Question added.", lessonId);
}

// Copies one of a lesson's existing practice questions into the exam.
export async function copyQuestion(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const sourceId = Number(formData.get("sourceQuestionId"));
  const g = await editable(examId, "create");
  const source = await prisma.question.findFirst({
    where: { id: sourceId, assessment: { kind: "EXERCISE", status: "PUBLISHED", lessonId: { in: g.lessonIds } } },
    include: { choices: { orderBy: { position: "asc" } }, assessment: { select: { lessonId: true } } },
  });
  if (!source) back(examId, "error", "That practice question could not be found.");
  const lessonId = source.assessment.lessonId;
  const already = await prisma.question.findFirst({ where: { assessmentId: examId, prompt: source.prompt } });
  if (already) back(examId, "error", "That question is already in the exam.", lessonId);
  const last = await prisma.question.findFirst({
    where: { assessmentId: examId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  await prisma.question.create({
    data: {
      assessmentId: examId,
      position: (last?.position ?? 0) + 1,
      prompt: source.prompt,
      explanation: source.explanation,
      sourceLessonId: lessonId,
      choices: { create: source.choices.map((c) => ({ position: c.position, text: c.text, isCorrect: c.isCorrect })) },
    },
  });
  back(examId, "ok", "Practice question added to the exam.", lessonId);
}

export async function deleteQuestion(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const questionId = Number(formData.get("questionId"));
  await editable(examId, "delete");
  await prisma.question.deleteMany({ where: { id: questionId, assessmentId: examId } });
  // Close the gap so questions stay numbered 1, 2, 3. Each moves down into a free number.
  const rest = await prisma.question.findMany({
    where: { assessmentId: examId },
    orderBy: { position: "asc" },
    select: { id: true, position: true },
  });
  for (const [i, q] of rest.entries()) {
    if (q.position !== i + 1) await prisma.question.update({ where: { id: q.id }, data: { position: i + 1 } });
  }
  back(examId, "ok", "Question removed.");
}

export async function moveQuestion(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const questionId = Number(formData.get("questionId"));
  const step = formData.get("direction") === "up" ? -1 : 1;
  await editable(examId);
  const all = await prisma.question.findMany({
    where: { assessmentId: examId },
    orderBy: { position: "asc" },
    select: { id: true, position: true },
  });
  const at = all.findIndex((q) => q.id === questionId);
  const other = all[at + step];
  if (at < 0 || !other) back(examId, "error", "That question cannot move further.");
  const mine = all[at];
  // Two questions cannot share a number, so one steps aside to 0 during the swap.
  await prisma.$transaction([
    prisma.question.update({ where: { id: mine.id }, data: { position: 0 } }),
    prisma.question.update({ where: { id: other.id }, data: { position: mine.position } }),
    prisma.question.update({ where: { id: mine.id }, data: { position: other.position } }),
  ]);
  back(examId, "ok", "Question moved.");
}

// Draft -> In review. Every question must be sound and linked to a lesson.
export async function submitForReview(formData: FormData) {
  const examId = Number(formData.get("examId"));
  await editable(examId);
  const questions = await prisma.question.findMany({
    where: { assessmentId: examId },
    orderBy: { position: "asc" },
    include: { choices: true },
  });
  if (questions.length < MIN_QUESTIONS) back(examId, "error", `An exam needs at least ${MIN_QUESTIONS} questions.`);
  const bad = questions.find((q) => questionProblems(q).length > 0);
  if (bad) back(examId, "error", `Question ${bad.position} is not ready: ${questionProblems(bad).join("; ")}.`);
  await prisma.assessment.update({ where: { id: examId }, data: { status: "IN_REVIEW", reviewNote: null } });
  back(examId, "ok", "Submitted for review. Another teacher or the Admin can now verify it.");
}

// The author takes the exam back to make changes. Verified questions stay verified until edited.
export async function reopenExam(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const g = await gate(examId, "update");
  if (!g.isAuthor && !g.isAdmin) back(examId, "error", "Only the exam's author can reopen it.");
  if (g.exam.status !== "IN_REVIEW" && g.exam.status !== "VERIFIED") back(examId, "error", "This exam cannot be reopened.");
  await prisma.assessment.update({
    where: { id: examId },
    data: { status: "DRAFT", verifiedById: null, verifiedAt: null },
  });
  back(examId, "ok", "The exam is a draft again.");
}

// A reviewer is any teacher except the author; the Admin may review any exam.
async function reviewing(examId: number) {
  const g = await gate(examId, "update");
  if (g.isAuthor && !g.isAdmin) back(examId, "error", "An exam must be verified by someone other than its author.");
  if (g.exam.status !== "IN_REVIEW") back(examId, "error", "This exam is not in review.");
  return g;
}

export async function verifyQuestion(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const questionId = Number(formData.get("questionId"));
  const on = formData.get("verified") === "yes";
  const g = await reviewing(examId);
  await prisma.question.updateMany({
    where: { id: questionId, assessmentId: examId },
    data: on ? { verifiedById: g.me.id, verifiedAt: new Date() } : { verifiedById: null, verifiedAt: null },
  });
  back(examId, "ok", on ? "Question verified." : "Verification removed.");
}

export async function returnToAuthor(formData: FormData) {
  const examId = Number(formData.get("examId"));
  await reviewing(examId);
  const note = clean(formData.get("note"), 2000);
  if (!note) back(examId, "error", "Say what needs changing before returning the exam.");
  await prisma.assessment.update({ where: { id: examId }, data: { status: "DRAFT", reviewNote: note } });
  back(examId, "ok", "Returned to the author with your note.");
}

// In review -> Verified, once every question has been verified.
export async function markVerified(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const g = await reviewing(examId);
  const open = await prisma.question.count({ where: { assessmentId: examId, verifiedById: null } });
  if (open > 0) back(examId, "error", `${open} question${open === 1 ? " is" : "s are"} not verified yet.`);
  await prisma.assessment.update({
    where: { id: examId },
    data: { status: "VERIFIED", verifiedById: g.me.id, verifiedAt: new Date(), reviewNote: null },
  });
  back(examId, "ok", "Exam verified. It can now be published to its course.");
}

// Verified -> Published: the exam appears on its chapter for learners.
export async function publishExam(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const g = await gate(examId, "assign");
  if (g.exam.status !== "VERIFIED" && g.exam.status !== "RETIRED")
    back(examId, "error", "Only a verified exam can be published.");
  if (g.exam.verifiedById === null) back(examId, "error", "This exam has not been verified.");
  await prisma.assessment.update({ where: { id: examId }, data: { status: "PUBLISHED", publishedAt: new Date() } });
  back(examId, "ok", "Published. Learners can now take this exam from its chapter.");
}

// Published -> Retired: hidden from learners; attempts already taken are kept.
export async function retireExam(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const g = await gate(examId, "assign");
  if (!g.isAuthor && !g.isAdmin) back(examId, "error", "Only the exam's author can retire it.");
  if (g.exam.status !== "PUBLISHED") back(examId, "error", "Only a published exam can be retired.");
  await prisma.assessment.update({ where: { id: examId }, data: { status: "RETIRED" } });
  back(examId, "ok", "Retired. Learners no longer see this exam.");
}

export async function deleteExam(formData: FormData) {
  const examId = Number(formData.get("examId"));
  const g = await gate(examId, "delete");
  if (!g.isAuthor && !g.isAdmin) back(examId, "error", "Only the exam's author can delete it.");
  if (g.exam.status === "PUBLISHED") back(examId, "error", "Retire a published exam before deleting it.");
  const attempts = await prisma.attempt.count({ where: { assessmentId: examId } });
  if (attempts > 0) back(examId, "error", "Learners have taken this exam, so it cannot be deleted. It stays retired.");
  await prisma.assessment.delete({ where: { id: examId } });
  redirect("/teach?ok=" + encodeURIComponent("Exam deleted."));
}
