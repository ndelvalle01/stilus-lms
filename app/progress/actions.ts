"use server";

import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { mayOpenCourse } from "@/lib/access";

// Called by the browser when a learner finishes an exercise set.
// Practice scores are self-reported; exams are the server-graded measurement.
export async function recordExerciseResult(assessmentId: number, correct: number) {
  const learner = await getCurrentLearner();
  if (!learner) return { saved: false };

  const exercise = await prisma.assessment.findFirst({
    where: { id: assessmentId, kind: "EXERCISE", status: "PUBLISHED" },
    include: { _count: { select: { questions: true } }, module: { select: { courseId: true } } },
  });
  // Only practice sets in courses assigned to this person count.
  if (!exercise || !(await mayOpenCourse(learner, exercise.module.courseId))) return { saved: false };
  const total = exercise?._count.questions ?? 0;
  if (total === 0) return { saved: false };

  // Never trust the count as sent: force it into the range 0..total.
  const right = Math.min(Math.max(Math.trunc(correct) || 0, 0), total);
  const score = (right / total) * 100;

  const key = { learnerId_assessmentId: { learnerId: learner.id, assessmentId } };
  const existing = await prisma.exerciseResult.findUnique({ where: key });
  await prisma.exerciseResult.upsert({
    where: key,
    update: {
      latestScore: score,
      bestScore: Math.max(score, existing?.bestScore ?? 0),
      completions: { increment: 1 },
    },
    create: { learnerId: learner.id, assessmentId, latestScore: score, bestScore: score },
  });
  return { saved: true };
}
