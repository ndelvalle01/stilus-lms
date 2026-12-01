"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { mayOpenCourse } from "@/lib/access";
import { MAX_ANSWER } from "@/lib/assignments";

// Saves a student's answer to an assignment, as a draft or handed in. Work can
// be changed and handed in again until the teacher has graded it.
export async function saveWork(formData: FormData) {
  const me = await requireLearner();
  const id = Number(formData.get("assignmentId"));
  const path = `/assignments/${id}`;
  const back = (kind: "ok" | "error", message: string): never => redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
  const work = Number.isInteger(id)
    ? await prisma.assignmentWork.findFirst({
        // Their own copy, in a classroom they still sit in.
        where: { assignmentId: id, learnerId: me.id, assignment: { classroom: { students: { some: { learnerId: me.id } } } } },
        select: {
          id: true,
          score: true,
          submittedAt: true,
          assignment: { select: { opensAt: true, classroom: { select: { status: true, courseId: true } } } },
        },
      })
    : null;
  if (!work) redirect("/assignments");
  const { assignment } = work;
  if (!(await mayOpenCourse(me, assignment.classroom.courseId))) redirect("/assignments");
  if (assignment.classroom.status !== "OPEN") back("error", "This classroom is closed, so work can no longer be handed in.");
  if (Date.now() < assignment.opensAt.getTime()) back("error", "This assignment is not open yet.");
  if (work.score !== null) back("error", "This work has been graded, so it can no longer be changed.");

  const answer = String(formData.get("answer") ?? "").replace(/\r\n/g, "\n").slice(0, MAX_ANSWER);
  const handIn = formData.get("intent") === "hand-in";
  if (handIn && answer.trim() === "") back("error", "Write your answer before handing it in.");
  if (!handIn && work.submittedAt !== null) back("error", "You have already handed this in. Use “Hand in again” to replace your answer.");
  await prisma.assignmentWork.update({
    where: { id: work.id },
    data: handIn ? { answer, submittedAt: new Date() } : { answer },
  });
  back("ok", handIn ? "Handed in. You can change it and hand it in again until your teacher grades it." : "Draft saved. It is not handed in yet.");
}
