"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { partWords } from "@/lib/parts";
import { MAX_BODY, MAX_TITLE, forumAccess } from "@/lib/forum";

const box = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

function go(path: string, kind: "ok" | "error", message: string, hash = ""): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}${hash}`);
}

const CLOSED = "This classroom is closed, so its forum can be read but no longer changed.";

// Starts a thread with its opening post.
export async function startThread(formData: FormData) {
  const a = await forumAccess(String(formData.get("classroomId")));
  const list = `/forum/${a.classroom.id}`;
  if (!a.mayPost) go(list, "error", a.open ? "You may read this forum but not post in it." : CLOSED);
  const title = box(formData, "title", MAX_TITLE);
  const body = box(formData, "body", MAX_BODY);
  if (!title) go(list, "error", "Give the thread a title.", "#start");
  if (!body) go(list, "error", "Write the first message.", "#start");
  // Every thread is about a chapter, and it must be one of this classroom's course.
  const moduleId = Number(formData.get("moduleId")) || 0;
  const chapter = moduleId ? await prisma.module.findFirst({ where: { id: moduleId, courseId: a.classroom.course.id }, select: { id: true } }) : null;
  if (!chapter) go(list, "error", `Choose the ${partWords(a.classroom.course.slug).one} the thread is about.`, "#start");
  const thread = await prisma.forumThread.create({
    data: { classroomId: a.classroom.id, moduleId: chapter.id, title, authorId: a.me.id, posts: { create: { authorId: a.me.id, body } } },
  });
  go(`${list}/${thread.id}`, "ok", "Thread started.");
}

// A thread of a forum the person may use, or back to the list.
async function threadOf(formData: FormData) {
  const a = await forumAccess(String(formData.get("classroomId")));
  const thread = await prisma.forumThread.findFirst({
    where: { id: Number(formData.get("threadId")) || 0, classroomId: a.classroom.id },
    select: { id: true, locked: true, authorId: true, _count: { select: { posts: true } } },
  });
  if (!thread) redirect(`/forum/${a.classroom.id}`);
  return { a, thread, list: `/forum/${a.classroom.id}`, path: `/forum/${a.classroom.id}/${thread.id}` };
}

export async function reply(formData: FormData) {
  const { a, thread, path } = await threadOf(formData);
  if (!a.mayPost) go(path, "error", a.open ? "You may read this forum but not post in it." : CLOSED);
  if (thread.locked && !a.moderator) go(path, "error", "This thread is locked, so it takes no more replies.");
  const body = box(formData, "body", MAX_BODY);
  if (!body) go(path, "error", "Write your reply.", "#reply");
  const now = new Date();
  const [post] = await prisma.$transaction([
    prisma.forumPost.create({ data: { threadId: thread.id, authorId: a.me.id, body, createdAt: now } }),
    prisma.forumThread.update({ where: { id: thread.id }, data: { lastPostAt: now } }),
  ]);
  go(path, "ok", "Reply posted.", `#post-${post.id}`);
}

// A person edits their own post. A moderator removes a post instead of rewriting it.
export async function editPost(formData: FormData) {
  const { a, thread, path } = await threadOf(formData);
  if (!a.mayPost) go(path, "error", a.open ? "You may read this forum but not post in it." : CLOSED);
  const body = box(formData, "body", MAX_BODY);
  if (!body) go(path, "error", "A post cannot be empty.");
  const id = Number(formData.get("postId")) || 0;
  if (thread.locked && !a.moderator) go(path, "error", "This thread is locked, so its posts can no longer be changed.");
  const done = await prisma.forumPost.updateMany({ where: { id, threadId: thread.id, authorId: a.me.id }, data: { body, editedAt: new Date() } });
  go(path, done.count ? "ok" : "error", done.count ? "Post saved." : "You can only edit your own posts.", `#post-${id}`);
}

// Deletes a reply: its author, or a moderator. The opening post goes only with its thread.
export async function deletePost(formData: FormData) {
  const { a, thread, path } = await threadOf(formData);
  if (!a.open || a.role === "viewer") go(path, "error", a.open ? "You may read this forum but not change it." : CLOSED);
  const id = Number(formData.get("postId")) || 0;
  const first = await prisma.forumPost.findFirst({ where: { threadId: thread.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
  if (first?.id === id) go(path, "error", "The opening post cannot be deleted without its thread. Delete the thread instead.");
  if (thread.locked && !a.moderator) go(path, "error", "This thread is locked, so its posts can no longer be changed.");
  const done = await prisma.forumPost.deleteMany({ where: { id, threadId: thread.id, ...(a.moderator ? {} : { authorId: a.me.id }) } });
  go(path, done.count ? "ok" : "error", done.count ? "Post deleted." : "You can only delete your own posts.");
}

// Deletes a whole thread: a moderator, or its author while nobody has replied.
export async function deleteThread(formData: FormData) {
  const { a, thread, list, path } = await threadOf(formData);
  if (!a.open || a.role === "viewer") go(path, "error", a.open ? "You may read this forum but not change it." : CLOSED);
  const own = thread.authorId === a.me.id && thread._count.posts <= 1 && !thread.locked;
  if (!a.moderator && !own) go(path, "error", "A thread with replies can only be deleted by the teacher.");
  await prisma.forumThread.delete({ where: { id: thread.id } });
  go(list, "ok", "Thread deleted.");
}

// Pins or locks a thread. Moderators only.
export async function moderateThread(formData: FormData) {
  const { a, thread, path } = await threadOf(formData);
  if (!a.moderator) go(path, "error", "Only the classroom's teacher may do that.");
  if (!a.open) go(path, "error", CLOSED);
  const what = String(formData.get("what"));
  const data = what === "pin" ? { pinned: true } : what === "unpin" ? { pinned: false } : what === "lock" ? { locked: true } : what === "unlock" ? { locked: false } : null;
  if (!data) go(path, "error", "Unknown action.");
  await prisma.forumThread.update({ where: { id: thread.id }, data });
  go(path, "ok", { pin: "Pinned to the top of the forum.", unpin: "Unpinned.", lock: "Thread locked. It takes no more replies.", unlock: "Thread unlocked." }[what as "pin"]);
}

// Notes that the person has seen the forum up to now.
export async function markForumSeen(classroomId: number) {
  const a = await forumAccess(classroomId);
  await prisma.forumVisit.upsert({
    where: { classroomId_learnerId: { classroomId: a.classroom.id, learnerId: a.me.id } },
    create: { classroomId: a.classroom.id, learnerId: a.me.id },
    update: { seenAt: new Date() },
  });
}
