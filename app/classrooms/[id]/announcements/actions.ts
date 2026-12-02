"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { ownClassrooms } from "@/lib/classrooms";
import { MAX_BODY, MAX_TITLE } from "@/lib/announcements";

const box = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

// The signed-in person and one of their own open classrooms. Only the
// classroom's teacher, or the Admin, posts and changes its announcements.
async function gate(formData: FormData, action: Action) {
  const me = await requireLearner();
  const id = Number(formData.get("classroomId"));
  const classroom = Number.isInteger(id) ? await prisma.classroom.findFirst({ where: { id, ...ownClassrooms(me) }, select: { id: true, status: true } }) : null;
  if (!classroom) redirect("/classrooms");
  const path = `/classrooms/${classroom.id}/announcements`;
  const back = (kind: "ok" | "error", message: string): never => redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
  if (!(await can(me, "classroom", action))) back("error", "Your role may not change this classroom's announcements.");
  if (classroom.status !== "OPEN") back("error", "This classroom is closed, so its announcements can no longer be changed.");
  return { me, classroom, back };
}

function written(formData: FormData) {
  const title = box(formData, "title", MAX_TITLE);
  const body = box(formData, "body", MAX_BODY);
  if (!title) return "Give the announcement a title.";
  if (!body) return "Write the announcement.";
  return { title, body, pinned: formData.get("pinned") === "on" };
}

export async function postAnnouncement(formData: FormData) {
  const { me, classroom, back } = await gate(formData, "update");
  const data = written(formData);
  if (typeof data === "string") return back("error", data);
  await prisma.announcement.create({ data: { ...data, classroomId: classroom.id, authorId: me.id } });
  back("ok", "Announcement posted. Every student in this classroom can see it.");
}

export async function editAnnouncement(formData: FormData) {
  const { classroom, back } = await gate(formData, "update");
  const data = written(formData);
  if (typeof data === "string") return back("error", data);
  // The classroom is part of the match, so an announcement cannot be changed through another classroom.
  const done = await prisma.announcement.updateMany({ where: { id: Number(formData.get("id")) || 0, classroomId: classroom.id }, data: { ...data, updatedAt: new Date() } });
  back(done.count ? "ok" : "error", done.count ? "Announcement saved." : "That announcement no longer exists.");
}

export async function pinAnnouncement(formData: FormData) {
  const { classroom, back } = await gate(formData, "update");
  const pinned = formData.get("pin") === "yes";
  // Pinning is not an edit, so the "edited" time is left alone.
  const done = await prisma.$executeRaw`UPDATE "Announcement" SET "pinned" = ${pinned} WHERE "id" = ${Number(formData.get("id")) || 0} AND "classroomId" = ${classroom.id}`;
  back(done ? "ok" : "error", done ? (pinned ? "Pinned to the top." : "Unpinned.") : "That announcement no longer exists.");
}

export async function deleteAnnouncement(formData: FormData) {
  const { classroom, back } = await gate(formData, "update");
  const done = await prisma.announcement.deleteMany({ where: { id: Number(formData.get("id")) || 0, classroomId: classroom.id } });
  back(done.count ? "ok" : "error", done.count ? "Announcement deleted." : "That announcement no longer exists.");
}
