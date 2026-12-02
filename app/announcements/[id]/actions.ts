"use server";

import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";

// Notes that the signed-in student has seen a classroom's announcements up to now.
export async function markSeen(classroomId: number) {
  const me = await requireLearner();
  if (!Number.isInteger(classroomId)) return;
  await prisma.classroomStudent.updateMany({ where: { classroomId, learnerId: me.id }, data: { announcementsSeenAt: new Date() } });
}
