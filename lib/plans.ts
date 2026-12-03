import { partWords } from "./parts";
import { notFound } from "next/navigation";
import { prisma } from "./db";
import { requireCourse } from "./access";

// Lesson plans: a leader's plan for each study session of a course. Staff with
// the course read them; students do not see them at all.

export type PlanDoc = {
  passage: string; // "Ruth 1"
  minutes: number;
  bigIdea: string;
  objectives: string[];
  background: string[]; // paragraphs for the leader
  opener: string;
  observe: string[]; // what does the passage say
  interpret: string[]; // what does it mean
  apply: string[]; // what do we do with it
  keyVerse?: { ref: string; text: string };
  crossReferences?: { ref: string; note: string }[];
  traditions?: string; // where churches read the passage differently
  closing: string;
  takeHome: string;
};

// How an hour's session divides, scaled to the plan's own length.
export function timings(minutes: number) {
  const parts: [string, number][] = [
    ["Open", 5],
    ["Read the passage aloud", 10],
    ["Observe", 10],
    ["Interpret", 15],
    ["Apply", 15],
    ["Close", 5],
  ];
  return parts.map(([name, m]) => ({ name, minutes: Math.max(1, Math.round((m * minutes) / 60)) }));
}

export const plansHref = (slug: string, n?: number) => `/courses/${slug}/plans${n ? `/${n}` : ""}`;
export const chaptersLabel = (from: number, to: number, slug = "") => {
  const w = partWords(slug);
  return to > from ? `${w.Many} ${from}–${to}` : `${w.One} ${from}`;
};

// The course, for a member of staff who has it. Students and strangers get "not found".
export async function planCourse(slug: string) {
  const course = await prisma.course.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, sourceBook: true, license: true, attributionUrl: true, publisher: true },
  });
  if (!course) notFound();
  const me = await requireCourse(course.id);
  if (me.role === "LEARNER") notFound();
  return { me, course };
}
