import { prisma } from "./db";

// Classroom IDs. Every classroom has a short ID that tells it apart from other
// classrooms of the same course, such as ASTR-2701-02: a subject prefix taken
// from the course, the year and month it starts, and a section number. One is
// given automatically; a teacher may type their own instead. No two classrooms share one.

export const MAX_CODE = 20;

// Words at the start of a book's name that say nothing about its subject.
const GENERIC = new Set([
  "college", "university", "introduction", "introductory", "intro", "principles", "concepts", "elementary",
  "intermediate", "contemporary", "fundamentals", "foundations", "essentials", "to", "of", "and", "the", "for", "in", "a", "kjv",
]);

// Four letters for a course, from the first telling word of its slug:
// "college-physics-2e" gives PHYS, "astronomy-2e" gives ASTR.
export function codePrefix(slug: string) {
  const words = slug.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1);
  const telling = words.filter((w) => !GENERIC.has(w));
  // A short first word borrows letters from the next: "us-history" gives USHI.
  const letters = (telling.length > 0 ? telling : words).join("") || "class";
  const first = (telling[0] ?? words[0] ?? "class").length >= 4 ? (telling[0] ?? words[0] ?? "class") : letters;
  return first.slice(0, 4).toUpperCase().padEnd(4, "X");
}

// A typed ID, tidied: capitals, digits, hyphens and full stops only. Null when nothing usable is left or it is too long.
export function cleanCode(raw: unknown): string | null {
  const text = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "-");
  return /^[A-Z0-9][A-Z0-9.-]*$/.test(text) && text.length <= MAX_CODE ? text : null;
}

// The next free ID for a classroom of this course starting on this date.
export async function nextCode(course: { slug: string }, startDate: Date) {
  const stem = `${codePrefix(course.slug)}-${String(startDate.getUTCFullYear()).slice(2)}${String(startDate.getUTCMonth() + 1).padStart(2, "0")}-`;
  const taken = new Set(
    (await prisma.classroom.findMany({ where: { code: { startsWith: stem } }, select: { code: true } })).map((c) => c.code)
  );
  for (let n = 1; ; n++) {
    const code = `${stem}${String(n).padStart(2, "0")}`;
    if (!taken.has(code)) return code;
  }
}

// A classroom's name with its ID in front, for headings and lists.
export const withId = (c: { code?: string | null; name: string }) => (c.code ? `${c.code} · ${c.name}` : c.name);
