"use server";

import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
import { mayOpenLesson } from "@/lib/access";
import { REVIEW_PAGE } from "@/lib/review";

const MAX_QUOTE = 2000;
const MAX_NOTE = 4000;

const tidy = (note: unknown) => String(note ?? "").trim().slice(0, MAX_NOTE) || null;

// Saves a highlighted passage, with an optional note, for the signed-in learner.
export async function saveHighlight(input: {
  lessonId: number;
  page: number;
  start: number;
  end: number;
  quote: string;
  note?: string;
}): Promise<{ ok: true; id: number } | { ok: false; reason: "signed-out" | "invalid" }> {
  const learner = await getCurrentLearner();
  if (!learner) return { ok: false, reason: "signed-out" };

  const { lessonId, page, start, end } = input;
  const quote = String(input.quote ?? "").slice(0, MAX_QUOTE);
  const whole = [lessonId, page, start, end].every((n) => Number.isInteger(n));
  // Page 0 is a chapter review; lesson pages start at 1.
  if (!whole || page < REVIEW_PAGE || start < 0 || end <= start || !quote.trim()) {
    return { ok: false, reason: "invalid" };
  }
  // Notes can only be attached to lessons in courses assigned to this person.
  if (!(await mayOpenLesson(learner, lessonId))) return { ok: false, reason: "invalid" };

  const row = await prisma.highlight.create({
    data: {
      learnerId: learner.id,
      lessonId,
      page,
      startOffset: start,
      endOffset: end,
      quote,
      note: tidy(input.note),
    },
  });
  return { ok: true, id: row.id };
}

// The learner's id is part of every change below, so nobody can alter another learner's notes.
export async function updateHighlightNote(id: number, note: string) {
  const learner = await getCurrentLearner();
  if (!learner || !Number.isInteger(id)) return { ok: false };
  const result = await prisma.highlight.updateMany({
    where: { id, learnerId: learner.id },
    data: { note: tidy(note) },
  });
  return { ok: result.count > 0 };
}

export async function deleteHighlight(id: number) {
  const learner = await getCurrentLearner();
  if (!learner || !Number.isInteger(id)) return { ok: false };
  const result = await prisma.highlight.deleteMany({ where: { id, learnerId: learner.id } });
  return { ok: result.count > 0 };
}

// Adds a bookmark for this page of a lesson, or removes it if it is already there.
export async function toggleBookmark(lessonId: number, page: number) {
  const learner = await getCurrentLearner();
  if (!learner) return { ok: false, bookmarked: false };
  if (!Number.isInteger(lessonId) || !Number.isInteger(page) || page < 1) return { ok: false, bookmarked: false };

  const key = { learnerId: learner.id, lessonId, page };
  const removed = await prisma.bookmark.deleteMany({ where: key });
  if (removed.count > 0) return { ok: true, bookmarked: false };

  if (!(await mayOpenLesson(learner, lessonId))) return { ok: false, bookmarked: false };
  await prisma.bookmark.create({ data: key });
  return { ok: true, bookmarked: true };
}

// Saves the free-standing note for one page of a lesson; an empty note removes it.
export async function savePageNote(lessonId: number, page: number, body: string) {
  const learner = await getCurrentLearner();
  if (!learner) return { ok: false };
  if (!Number.isInteger(lessonId) || !Number.isInteger(page) || page < 1) return { ok: false };

  const key = { learnerId: learner.id, lessonId, page };
  const text = tidy(body);
  if (!text) {
    await prisma.pageNote.deleteMany({ where: key });
    return { ok: true };
  }
  if (!(await mayOpenLesson(learner, lessonId))) return { ok: false };
  await prisma.pageNote.upsert({
    where: { learnerId_lessonId_page: key },
    update: { body: text },
    create: { ...key, body: text },
  });
  return { ok: true };
}

export async function deletePageNote(id: number) {
  const learner = await getCurrentLearner();
  if (!learner || !Number.isInteger(id)) return { ok: false };
  const result = await prisma.pageNote.deleteMany({ where: { id, learnerId: learner.id } });
  return { ok: result.count > 0 };
}

export async function deleteBookmark(id: number) {
  const learner = await getCurrentLearner();
  if (!learner || !Number.isInteger(id)) return { ok: false };
  const result = await prisma.bookmark.deleteMany({ where: { id, learnerId: learner.id } });
  return { ok: result.count > 0 };
}
