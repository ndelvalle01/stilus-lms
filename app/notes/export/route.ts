import { partWords } from "@/lib/parts";
import { getCurrentLearner } from "@/lib/auth";
import { notesFor } from "../data";
import { REVIEW_PAGE, reviewHref } from "@/lib/review";

const day = (d: Date) => d.toISOString().slice(0, 10);
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const quoted = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const tag = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Downloads the learner's highlights, notes and bookmarks as one Markdown file
// laid out for Obsidian: YAML properties on top, a heading per course and lesson,
// each highlight as a quote callout with its note underneath.
//   /notes/export                 everything
//   /notes/export?course=<slug>   one course
export async function GET(request: Request) {
  const learner = await getCurrentLearner();
  if (!learner) return new Response("Sign in to export your notes.", { status: 401 });

  const url = new URL(request.url);
  const slug = url.searchParams.get("course") ?? undefined;
  const courses = await notesFor(learner.id, slug);
  const today = day(new Date());
  const count = (pick: "highlights" | "bookmarks" | "pageNotes") =>
    courses.reduce((n, c) => n + c.lessons.reduce((m, l) => m + l[pick].length, 0), 0);
  const title = slug && courses[0] ? `${courses[0].title} — notes` : "Stilus LMS notes";

  const out: string[] = [
    "---",
    `title: ${quoted(title)}`,
    "source: Stilus LMS",
    `exported: ${today}`,
    `highlights: ${count("highlights")}`,
    `bookmarks: ${count("bookmarks")}`,
    `page_notes: ${count("pageNotes")}`,
    "tags:",
    "  - stilus",
    "  - study-notes",
    ...courses.map((c) => `  - ${tag(c.title)}`),
    "---",
    "",
    `# ${title}`,
    "",
  ];
  if (courses.length === 0) out.push("No highlights, notes or bookmarks yet.", "");

  for (const course of courses) {
    out.push(`## ${course.title}`, "");
    for (const lesson of course.lessons) {
      // A highlight made on a chapter review (page 0) links back to the review.
      const link = (page: number) =>
        page === REVIEW_PAGE
          ? `${url.origin}${reviewHref(course.slug, lesson.chapterPosition)}#lesson-${lesson.lessonId}`
          : `${url.origin}/lessons/${lesson.lessonId}${page > 1 ? `?page=${page}` : ""}`;
      out.push(`### ${lesson.title}`, "", `*${lesson.chapter}*`, "");
      for (const n of lesson.pageNotes) {
        out.push(`**Page ${n.page} note** · ${day(n.updatedAt)}`, "");
        out.push(...n.body.split(/\r?\n/).map((line) => line.trimEnd()), "");
        out.push(`[Open in Stilus LMS](${link(n.page)})`, "");
      }
      for (const h of lesson.highlights) {
        out.push(`> [!quote] ${h.page === REVIEW_PAGE ? `${partWords(course.slug).One} review` : `Page ${h.page}`} · ${day(h.createdAt)}`, `> ${oneLine(h.quote)}`, "");
        if (h.note) out.push(...h.note.split(/\r?\n/).map((line) => line.trimEnd()), "");
        out.push(`[Open in Stilus LMS](${link(h.page)})`, "");
      }
      if (lesson.bookmarks.length > 0) {
        out.push("**Bookmarks**", "");
        for (const b of lesson.bookmarks) out.push(`- [Page ${b.page}](${link(b.page)}) · ${day(b.createdAt)}`);
        out.push("");
      }
    }
  }

  const file = `stilus-notes-${slug ?? "all"}-${today}.md`;
  return new Response(out.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
