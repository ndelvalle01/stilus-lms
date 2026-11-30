"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { mayOpenCourse } from "@/lib/access";
import { examFreeze } from "@/lib/classrooms";

const GRACE_MS = 30_000; // allowance for network delay on a timed exam

export async function startAttempt(formData: FormData) {
  const assessmentId = Number(formData.get("assessmentId"));
  const exam = await prisma.assessment.findFirst({
    where: { id: assessmentId, kind: "EXAM", status: "PUBLISHED" },
    include: { module: { select: { courseId: true } } },
  });
  if (!exam) throw new Error("Exam not found");

  const learner = await requireLearner();
  if (!(await mayOpenCourse(learner, exam.module.courseId))) throw new Error("This course is not assigned to you");
  // A closed classroom ends exam-taking for its students; the exam page explains why.
  if (await examFreeze(learner, exam.module.courseId)) redirect(`/exams/${assessmentId}`);
  const attempt = await prisma.attempt.create({
    data: { learnerId: learner.id, assessmentId },
  });
  redirect(`/exams/${assessmentId}/attempts/${attempt.id}`);
}

export async function submitAttempt(formData: FormData) {
  const attemptId = Number(formData.get("attemptId"));
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      assessment: { include: { questions: { include: { choices: true } }, module: { select: { courseId: true } } } },
    },
  });
  if (!attempt) throw new Error("Attempt not found");
  const learner = await requireLearner();
  if (attempt.learnerId !== learner.id) throw new Error("Not your attempt");
  if (!(await mayOpenCourse(learner, attempt.assessment.module.courseId)))
    throw new Error("This course is not assigned to you");

  const url = `/exams/${attempt.assessmentId}/attempts/${attempt.id}`;
  if (attempt.submittedAt) redirect(url); // already graded; never grade twice

  const limit = attempt.assessment.timeLimitMinutes;
  const late =
    limit !== null && Date.now() > attempt.startedAt.getTime() + limit * 60_000 + GRACE_MS;

  // Grade against the answer key held in the database, not anything the browser claims.
  const responses: { attemptId: number; questionId: number; choiceId: number }[] = [];
  let correct = 0;
  for (const q of attempt.assessment.questions) {
    const choiceId = Number(formData.get(`q-${q.id}`));
    const choice = late ? undefined : q.choices.find((c) => c.id === choiceId);
    if (!choice) continue; // unanswered, or submitted after the deadline
    if (choice.isCorrect) correct++;
    responses.push({ attemptId, questionId: q.id, choiceId: choice.id });
  }
  const score = (correct / attempt.assessment.questions.length) * 100;

  await prisma.$transaction([
    prisma.response.createMany({ data: responses }),
    prisma.attempt.update({
      where: { id: attemptId },
      data: { submittedAt: new Date(), score },
    }),
  ]);
  redirect(url);
}
