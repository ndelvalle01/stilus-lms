import { prisma } from "@/lib/db";
import { splitPages } from "@/lib/paging";
import { htmlToText, snippet } from "@/lib/text";

const WHERE = {
  id: true,
  title: true,
  module: {
    select: { position: true, title: true, course: { select: { slug: true, title: true } } },
  },
} as const;

// Search for the command palette: /api/search?q=words
// Returns courses and lessons whose title matches, then lessons whose text
// matches, each of those with the page the words are on and a short excerpt.
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return Response.json({ courses: [], lessons: [] });
  const contains = { contains: q, mode: "insensitive" as const };

  const [courses, byTitle] = await Promise.all([
    prisma.course.findMany({
      where: { title: contains },
      orderBy: { title: "asc" },
      take: 6,
      select: { slug: true, title: true },
    }),
    prisma.lesson.findMany({ where: { title: contains }, orderBy: { id: "asc" }, take: 8, select: WHERE }),
  ]);
  const byText = await prisma.lesson.findMany({
    where: { searchText: contains, id: { notIn: byTitle.map((l) => l.id) } },
    orderBy: { id: "asc" },
    take: 12,
    select: { ...WHERE, content: true },
  });

  const needle = q.toLowerCase();
  const lessons = [
    ...byTitle.map((l) => ({ ...shape(l), page: 1, excerpt: "" })),
    ...byText.map((l) => {
      // Find the page of the lesson the words are on.
      const texts = splitPages(l.content).map(htmlToText);
      const at = texts.findIndex((t) => t.toLowerCase().includes(needle));
      const page = at < 0 ? 1 : at + 1;
      return { ...shape(l), page, excerpt: snippet(texts[page - 1] ?? "", q) };
    }),
  ];
  return Response.json({ courses, lessons });
}

function shape(l: {
  id: number;
  title: string;
  module: { position: number; title: string; course: { slug: string; title: string } };
}) {
  return {
    id: l.id,
    title: l.title,
    course: l.module.course.title,
    chapter: `Chapter ${l.module.position}: ${l.module.title}`,
  };
}
