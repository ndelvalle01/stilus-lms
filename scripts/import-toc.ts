import { readFileSync } from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/db";
import { bookDir, bookFromArgs, collectionFile } from "../lib/books";

const BOOK = bookFromArgs();
const BOOK_DIR = bookDir(BOOK);

// Books differ in whether they write tags as <col:content> or plain <content>,
// so prefixes are dropped and every book reads the same way.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  isArray: (name) => name === "subcollection" || name === "module",
});

// Titles can carry numbered character codes such as &#x2019; (a curly apostrophe).
function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

// A tag with attributes parses to an object; its text is under "#text".
function text(node: unknown): string {
  if (typeof node === "object" && node !== null) {
    return decode(String((node as Record<string, unknown>)["#text"] ?? ""));
  }
  return decode(String(node ?? ""));
}

function lessonTitle(moduleId: string): string {
  const file = path.join(BOOK_DIR, "modules", moduleId, "index.cnxml");
  return text(parser.parse(readFileSync(file, "utf8")).document.title);
}

// The chapters of a book, in order. Some books group their chapters into
// units (a section holding sections); those are opened up so that a chapter
// is always the section that directly holds the lessons.
function chaptersOf(content: any): any[] {
  return (content?.subcollection ?? []).flatMap((section: any) => {
    const inner = section.content ?? {};
    return (inner.subcollection ?? []).length > 0 ? chaptersOf(inner) : [section];
  });
}

async function main() {
  const file = collectionFile(BOOK);
  const book = parser.parse(readFileSync(file, "utf8")).collection;

  const meta = book.metadata;
  const slug = text(meta.slug);
  if (slug !== BOOK) throw new Error(`${file} is for "${slug}", expected "${BOOK}"`);
  const title = text(meta.title);
  const courseData = {
    title,
    sourceBook: title,
    license: text(meta.license),
    attributionUrl: `https://openstax.org/books/${slug}/pages/1-introduction`,
  };
  const course = await prisma.course.upsert({
    where: { slug },
    update: courseData,
    // A new course is marked by its licence. An existing one keeps its mark, so a
    // switch the platform's Admin has set by hand is not undone by a later import.
    create: { slug, ...courseData, nonCommercial: /non-?commercial|(^|[^a-z])nc([^a-z]|$)/i.test(courseData.license) },
  });

  const chapters = chaptersOf(book.content);
  for (const [i, chapter] of chapters.entries()) {
    const chapterTitle = text(chapter.title);
    const mod = await prisma.module.upsert({
      where: { courseId_position: { courseId: course.id, position: i + 1 } },
      update: { title: chapterTitle },
      create: { courseId: course.id, position: i + 1, title: chapterTitle },
    });

    const sections = chapter.content?.module ?? [];
    for (const [j, section] of sections.entries()) {
      const id = section["@_document"];
      const lessonData = {
        title: lessonTitle(id),
        sourceUrl: `modules/${id}/index.cnxml`,
      };
      await prisma.lesson.upsert({
        where: { moduleId_position: { moduleId: mod.id, position: j + 1 } },
        update: lessonData,
        create: { moduleId: mod.id, position: j + 1, content: "", ...lessonData },
      });
    }
    console.log(`Chapter ${i + 1}: ${chapterTitle} (${sections.length} sections)`);
  }
}

main().finally(() => prisma.$disconnect());
