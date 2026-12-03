import { partWords } from "@/lib/parts";
import { prisma } from "@/lib/db";

const LESSON = {
  id: true,
  title: true,
  position: true,
  module: {
    select: { position: true, title: true, course: { select: { slug: true, title: true } } },
  },
} as const;

export type NoteLesson = {
  lessonId: number;
  title: string;
  chapter: string;
  chapterPosition: number;
  order: number; // reading order within the course
  highlights: { id: number; page: number; quote: string; note: string | null; createdAt: Date }[];
  bookmarks: { id: number; page: number; createdAt: Date }[];
  pageNotes: { id: number; page: number; body: string; updatedAt: Date }[];
};
export type NoteCourse = { slug: string; title: string; lessons: NoteLesson[] };

// Everything a learner has highlighted, noted or bookmarked, grouped by course and
// then by lesson, in reading order. Pass a course slug to keep only that course.
export async function notesFor(learnerId: number, onlySlug?: string): Promise<NoteCourse[]> {
  const [highlights, bookmarks, pageNotes] = await Promise.all([
    prisma.highlight.findMany({
      where: { learnerId },
      orderBy: [{ lessonId: "asc" }, { page: "asc" }, { startOffset: "asc" }],
      select: { id: true, page: true, quote: true, note: true, createdAt: true, lesson: { select: LESSON } },
    }),
    prisma.bookmark.findMany({
      where: { learnerId },
      orderBy: [{ lessonId: "asc" }, { page: "asc" }],
      select: { id: true, page: true, createdAt: true, lesson: { select: LESSON } },
    }),
    prisma.pageNote.findMany({
      where: { learnerId },
      orderBy: [{ lessonId: "asc" }, { page: "asc" }],
      select: { id: true, page: true, body: true, updatedAt: true, lesson: { select: LESSON } },
    }),
  ]);

  const courses = new Map<string, NoteCourse>();
  const lessons = new Map<number, NoteLesson>();
  const slot = (lesson: (typeof highlights)[number]["lesson"]) => {
    const found = lessons.get(lesson.id);
    if (found) return found;
    const { course } = lesson.module;
    if (!courses.has(course.slug)) courses.set(course.slug, { slug: course.slug, title: course.title, lessons: [] });
    const made: NoteLesson = {
      lessonId: lesson.id,
      title: lesson.title,
      chapter: `${partWords(course.slug).One} ${lesson.module.position}: ${lesson.module.title}`,
      chapterPosition: lesson.module.position,
      order: lesson.module.position * 1000 + lesson.position,
      highlights: [],
      bookmarks: [],
      pageNotes: [],
    };
    lessons.set(lesson.id, made);
    courses.get(course.slug)!.lessons.push(made);
    return made;
  };
  for (const { lesson, ...h } of highlights) slot(lesson).highlights.push(h);
  for (const { lesson, ...b } of bookmarks) slot(lesson).bookmarks.push(b);
  for (const { lesson, ...n } of pageNotes) slot(lesson).pageNotes.push(n);

  return [...courses.values()]
    .filter((c) => !onlySlug || c.slug === onlySlug)
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((c) => ({ ...c, lessons: c.lessons.sort((a, b) => a.order - b.order) }));
}
