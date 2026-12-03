import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { prisma } from "../lib/db";
import { htmlToText } from "../lib/text";
import { KJV_BOOKS, KJV_LICENSE, KJV_PUBLISHER, KJV_SOURCE, kjvSlug } from "../lib/kjv";

// Brings books of the King James Bible in as courses.
//
//   npx tsx scripts/import-kjv.ts ruth philippians
//   npx tsx scripts/import-kjv.ts all          every book that has study material
//
// A book needs two files: its text, kjv/text/<Book>.json, and the study
// material written for it, kjv/study/<book>.json. Safe to run again: courses,
// chapters, passages and plans are matched by their place in the book, so
// lessons keep their ids and students keep their highlights, notes and progress.

const ROOT = path.join(__dirname, "..", "kjv");
const WORDS_PER_MINUTE = 200;

type Verse = { verse: string; text: string };
type Text = { book: string; chapters: { chapter: string; verses: Verse[] }[] };
type Passage = {
  title: string;
  from: number;
  to: number;
  lead: string;
  points: string[];
  summary: string;
  reflect: string[];
  terms?: { term: string; meaning: string }[];
};
type Plan = { title: string; fromChapter: number; toChapter: number; keyVerse?: string } & Record<string, unknown>;
type Study = { book: string; chapters: { title: string; passages: Passage[] }[]; plans: Plan[] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const en = "–";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// The lesson for one passage: its verses, then the study material written for it.
function passageHtml(verses: Verse[], chapter: number, p: Passage) {
  const lines = verses
    .filter((v) => Number(v.verse) >= p.from && Number(v.verse) <= p.to)
    .map((v) => `<p class="verse"><sup class="vn">${v.verse}</sup> ${esc(v.text)}</p>`);
  if (lines.length !== p.to - p.from + 1) fail(`Chapter ${chapter}: verses ${p.from}${en}${p.to} are not all in the text.`);
  const terms = p.terms ?? [];
  return [
    `<div class="scripture">${lines.join("")}</div>`,
    `<h2 class="summary">Summary</h2><p>${esc(p.summary)}</p>`,
    `<h2 class="reflect">For reflection</h2><ol class="reflect">${p.reflect.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>`,
    terms.length
      ? `<section class="glossary"><h2>Key Terms</h2><dl>${terms.map((t) => `<dt>${esc(t.term)}</dt><dd>${esc(t.meaning)}</dd>`).join("")}</dl></section>`
      : "",
  ].join("\n");
}

async function importBook(key: string) {
  const book = KJV_BOOKS.find((b) => kjvSlug(b.name) === `kjv-${key}`);
  if (!book) fail(`"${key}" is not a book of the Bible. Use names such as ruth, 1-samuel, song-of-solomon.`);
  const textFile = path.join(ROOT, "text", `${book.name.replace(/ /g, "")}.json`);
  const studyFile = path.join(ROOT, "study", `${key}.json`);
  if (!existsSync(textFile)) fail(`Missing ${textFile}`);
  if (!existsSync(studyFile)) fail(`Missing ${studyFile}: no study material has been written for ${book.name} yet.`);
  const text: Text = JSON.parse(readFileSync(textFile, "utf8"));
  const study: Study = JSON.parse(readFileSync(studyFile, "utf8"));
  if (study.chapters.length !== text.chapters.length) fail(`${book.name} has ${text.chapters.length} chapters but its study file covers ${study.chapters.length}.`);

  const slug = kjvSlug(book.name);
  const data = { title: `${book.name} (KJV)`, sourceBook: KJV_SOURCE, license: KJV_LICENSE, attributionUrl: "", publisher: KJV_PUBLISHER };
  const course = await prisma.course.upsert({ where: { slug }, update: data, create: { slug, ...data } });

  let lessons = 0;
  for (const [i, chapter] of study.chapters.entries()) {
    const verses = text.chapters[i].verses;
    // Every verse of the chapter must fall in exactly one passage, in order.
    let next = 1;
    for (const p of chapter.passages) {
      if (p.from !== next || p.to < p.from) fail(`${book.name} ${i + 1}: passage "${p.title}" should start at verse ${next}.`);
      next = p.to + 1;
    }
    if (next - 1 !== verses.length) fail(`${book.name} ${i + 1} has ${verses.length} verses but its passages end at ${next - 1}.`);

    const mod = await prisma.module.upsert({
      where: { courseId_position: { courseId: course.id, position: i + 1 } },
      update: { title: chapter.title },
      create: { courseId: course.id, position: i + 1, title: chapter.title },
    });
    for (const [j, p] of chapter.passages.entries()) {
      const content = passageHtml(verses, i + 1, p);
      const searchText = htmlToText(content);
      const minutes = Math.max(1, Math.round(searchText.split(/\s+/).length / WORDS_PER_MINUTE));
      const lesson = {
        title: `${book.name} ${i + 1}:${p.from}${p.to > p.from ? `${en}${p.to}` : ""} · ${p.title}`,
        sourceUrl: `kjv/${key}/${i + 1}/${p.from}-${p.to}`,
        content,
        searchText,
        summary: { source: "objectives", lead: p.lead, points: p.points, minutes },
      };
      await prisma.lesson.upsert({
        where: { moduleId_position: { moduleId: mod.id, position: j + 1 } },
        update: lesson,
        create: { moduleId: mod.id, position: j + 1, ...lesson },
      });
      lessons++;
    }
    // A passage dropped from the study file leaves no lesson behind.
    await prisma.lesson.deleteMany({ where: { moduleId: mod.id, position: { gt: chapter.passages.length } } });
  }

  // The key verse of a plan is named by its reference, such as "1:16-17", and its words are taken from the text.
  const quote = (ref: string) => {
    const m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(ref);
    if (!m) fail(`${book.name}: key verse "${ref}" should look like 1:16 or 1:16-17.`);
    const [c, a, b] = [Number(m[1]), Number(m[2]), Number(m[3] ?? m[2])];
    const found = (text.chapters[c - 1]?.verses ?? []).filter((v) => Number(v.verse) >= a && Number(v.verse) <= b);
    if (found.length !== b - a + 1) fail(`${book.name}: key verse ${ref} is not in the text.`);
    return { ref: `${book.name} ${c}:${a}${b > a ? `${en}${b}` : ""}`, text: found.map((v) => v.text).join(" ") };
  };
  for (const [i, { title, fromChapter, toChapter, keyVerse, ...rest }] of study.plans.entries()) {
    if (fromChapter < 1 || toChapter > study.chapters.length || toChapter < fromChapter) fail(`${book.name}: plan "${title}" names chapters the book does not have.`);
    const plan = { ...rest, ...(keyVerse ? { keyVerse: quote(keyVerse) } : {}) };
    await prisma.lessonPlan.upsert({
      where: { courseId_position: { courseId: course.id, position: i + 1 } },
      update: { title, fromChapter, toChapter, plan },
      create: { courseId: course.id, position: i + 1, title, fromChapter, toChapter, plan },
    });
  }
  await prisma.lessonPlan.deleteMany({ where: { courseId: course.id, position: { gt: study.plans.length } } });
  console.log(`${data.title}: ${study.chapters.length} chapters, ${lessons} passages, ${study.plans.length} session plans.`);
}

async function main() {
  const asked = process.argv.slice(2).map((a) => a.toLowerCase());
  if (asked.length === 0) fail("Name the books to import, such as: ruth philippians. Or: all");
  const keys = asked.includes("all") ? readdirSync(path.join(ROOT, "study")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : asked;
  for (const key of keys) await importBook(key);
  console.log("Assign the courses to accounts under Administration, Accounts, as with any other course.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
