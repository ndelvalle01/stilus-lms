"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { ownClassrooms } from "@/lib/classrooms";
import { MAX_LONG, MAX_SHORT } from "@/lib/syllabus";

const box = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

// Saves the written parts of a classroom's syllabus, and publishes or withdraws
// it. Only the classroom's own teacher, or the Admin, may.
export async function saveSyllabus(formData: FormData) {
  const me = await requireLearner();
  const id = Number(formData.get("classroomId"));
  const path = `/classrooms/${id}/syllabus`;
  const back = (kind: "ok" | "error", message: string): never => redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
  const classroom = Number.isInteger(id) ? await prisma.classroom.findFirst({ where: { id, ...ownClassrooms(me) }, select: { id: true } }) : null;
  if (!classroom) redirect("/classrooms");
  if (!(await can(me, "classroom", "update"))) back("error", "Your role may not change this classroom's syllabus.");

  const intent = String(formData.get("intent"));
  const data = {
    description: box(formData, "description", MAX_LONG),
    outcomes: box(formData, "outcomes", MAX_LONG),
    contact: box(formData, "contact", MAX_SHORT),
    officeHours: box(formData, "officeHours", MAX_SHORT),
    materials: box(formData, "materials", MAX_LONG),
    gradingScale: box(formData, "gradingScale", MAX_LONG),
    policies: box(formData, "policies", MAX_LONG),
    updatedById: me.id,
    ...(intent === "publish" ? { publishedAt: new Date() } : intent === "withdraw" ? { publishedAt: null } : {}),
  };
  await prisma.syllabus.upsert({ where: { classroomId: classroom.id }, create: { ...data, classroomId: classroom.id }, update: data });
  back(
    "ok",
    intent === "publish"
      ? "Syllabus published. Students in this classroom can now read it."
      : intent === "withdraw"
        ? "Syllabus withdrawn. Students no longer see it."
        : "Syllabus saved."
  );
}
