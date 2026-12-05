"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { mayOpenLesson } from "@/lib/access";
import { can, type Action } from "@/lib/entitlements";
import { MAX_AUTHOR, MAX_DETAILS, MAX_NOTE, MAX_TITLE, MAX_URL, asKind, cleanUrl, referencesHref } from "@/lib/references";

const text = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);

// Sends the person back to the lesson's reference page with a message.
function back(lessonId: number, kind: "ok" | "error", message: string): never {
  redirect(`${referencesHref(lessonId)}?${kind}=${encodeURIComponent(message)}#added`);
}

// Only someone whose role may do this to references, in a course assigned to them.
async function allowed(lessonId: number, action: Action) {
  const me = await requireLearner();
  if (!Number.isInteger(lessonId) || !(await mayOpenLesson(me, lessonId))) redirect("/");
  if (!(await can(me, "reference", action))) back(lessonId, "error", "Your role may not change this lesson's references.");
  return me;
}

// The boxes of the add and edit forms, checked. Returns a message instead when something is wrong.
function fields(formData: FormData) {
  const title = text(formData, "title", MAX_TITLE);
  if (title === "") return "Give the reference a title.";
  const url = cleanUrl(String(formData.get("url") ?? "").slice(0, MAX_URL));
  if (url === null) return "The link must be a web address starting with http:// or https://.";
  return {
    kind: asKind(formData.get("kind")),
    title,
    author: text(formData, "author", MAX_AUTHOR),
    details: text(formData, "details", MAX_DETAILS),
    url,
    note: text(formData, "note", MAX_NOTE),
  };
}

export async function addReference(formData: FormData) {
  const lessonId = Number(formData.get("lessonId"));
  const me = await allowed(lessonId, "create");
  const data = fields(formData);
  if (typeof data === "string") back(lessonId, "error", data);
  await prisma.lessonReference.create({ data: { ...data, lessonId, createdById: me.id, organizationId: me.organizationId } });
  back(lessonId, "ok", "Reference added. Everyone in the course can see it.");
}

export async function updateReference(formData: FormData) {
  const lessonId = Number(formData.get("lessonId"));
  await allowed(lessonId, "update");
  const data = fields(formData);
  if (typeof data === "string") back(lessonId, "error", data);
  // The lesson is part of the match, so a reference cannot be changed through another lesson's page.
  const done = await prisma.lessonReference.updateMany({ where: { id: Number(formData.get("id")) || 0, lessonId }, data });
  back(lessonId, done.count ? "ok" : "error", done.count ? "Reference saved." : "That reference no longer exists.");
}

export async function removeReference(formData: FormData) {
  const lessonId = Number(formData.get("lessonId"));
  await allowed(lessonId, "delete");
  const done = await prisma.lessonReference.deleteMany({ where: { id: Number(formData.get("id")) || 0, lessonId } });
  back(lessonId, done.count ? "ok" : "error", done.count ? "Reference removed." : "That reference no longer exists.");
}
