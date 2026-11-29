import { readFileSync } from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/db";
import { bookDir, bookFromArgs, collectionFile } from "../lib/books";

const BOOK = bookFromArgs();
const BOOK_DIR = bookDir(BOOK);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => name === "col:subcollection" || name === "col:module",
});

// A tag with attributes parses to an object; its text is under "#text".
function text(node: unknown): string {
  if (typeof node === "object" && node !== null) {
    return String((node as Record<string, unknown>)["#text"] ?? "");
  }
  return String(node ?? "");
}

function lessonTitle(moduleId: string): string {
  const file = path.join(BOOK_DIR, "modules", moduleId, "index.cnxml");
  return text(parser.parse(readFileSync(file, "utf8")).document.title);
}

async function main() {
  const file = collectionFile(BOOK);
  const book = parser.parse(readFileSync(file, "utf8"))["col:collection"];

  // Some collection files write the metadata tag with a "col:" prefix.
  const meta = book.metadata ?? book["col:metadata"];
  const slug = text(meta["md:slug"]);
  if (slug !== BOOK) throw new Error(`${file} is for "${slug}", expected "${BOOK}"`);
  const title = text(meta["md:title"]);
  const courseData = {
    title,
    sourceBook: title,
    license: text(meta["md:license"]),
    attributionUrl: `https://openstax.org/books/${slug}/pages/1-introduction`,
  };
  const course = await prisma.course.upsert({
    where: { slug },
    update: courseData,
    create: { slug, ...courseData },
  });

  const chapters = book["col:content"]["col:subcollection"] ?? [];
  for (const [i, chapter] of chapters.entries()) {
    const chapterTitle = text(chapter["md:title"]);
    const mod = await prisma.module.upsert({
      where: { courseId_position: { courseId: course.id, position: i + 1 } },
      update: { title: chapterTitle },
      create: { courseId: course.id, position: i + 1, title: chapterTitle },
    });

    const sections = chapter["col:content"]["col:module"] ?? [];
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
