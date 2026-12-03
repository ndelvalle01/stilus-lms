import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../lib/db";
import { htmlToText } from "../lib/text";
import { PAGE_BREAK } from "../lib/paging";
import { Prisma } from "../generated/prisma/client";
import { KJV_LICENSE, KJV_PUBLISHER, KJV_SOURCE } from "../lib/kjv";

// Brings the King James Bible in as courses, or puts right what is there.
//
//   npx tsx scripts/import-kjv.ts
//
// It reads three things from the kjv folder:
//   outline.json        the courses and their study units, each a run of chapters
//   text/<Book>.json    the text of each book
//   study/<book>.json   study material, for the books that have it
//
// A unit holds one lesson for each chapter of the Bible in it. Where the book
// has study material the chapter is read passage by passage instead, each
// passage a lesson with a summary, questions and key terms, and the book's
// session plans are attached to the units they cover. A study file may give a
// chapter a single passage covering all of it; the chapter is then one lesson
// with one summary and set of questions, which is how the long books are done.
//
// Safe to run again, and after the outline or a study file is edited. A lesson
// is known by the chapter or passage it holds, so when units are redrawn the
// lessons move to their new place and students keep their progress, highlights
// and notes. When a chapter first gains study material, marks made on the
// undivided chapter stay with its first passage.

const ROOT = path.join(__dirname, "..", "kjv");
const WORDS_PER_MINUTE = 200;
const VERSES_PER_PAGE = 30; // a long chapter read as plain text is turned in pages of about this many verses
const en = "–";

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
type Unit = { book: string; from: number; to: number; title: string };
type OutlineCourse = { slug: string; title: string; units: Unit[] };
type Wanted = { key: string; inherits?: string; unit: number; title: string; content: string; summary: Prisma.InputJsonValue | typeof Prisma.DbNull };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const bookKey = (book: string) => book.toLowerCase().replace(/\s+/g, "-");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const texts = new Map<string, Text>();
function textOf(book: string) {
  if (!texts.has(book)) {
    const file = path.join(ROOT, "text", `${book.replace(/ /g, "")}.json`);
    if (!existsSync(file)) fail(`Missing ${file}`);
    texts.set(book, JSON.parse(readFileSync(file, "utf8")));
  }
  return texts.get(book)!;
}

const studies = new Map<string, Study | null>();
function studyOf(book: string) {
  if (!studies.has(book)) {
    const file = path.join(ROOT, "study", `${bookKey(book)}.json`);
    const study: Study | null = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
    if (study && study.chapters.length !== textOf(book).chapters.length)
      fail(`${book} has ${textOf(book).chapters.length} chapters but its study file covers ${study.chapters.length}.`);
    studies.set(book, study);
  }
  return studies.get(book)!;
}

const verseHtml = (v: Verse) => `<p class="verse"><sup class="vn">${v.verse}</sup> ${esc(v.text)}</p>`;

// A chapter's opening words: "In the beginning God created the heaven and the earth".
function openingWords(verse: string) {
  const clean = verse.replace(/[()]/g, "").trim();
  // The first clause, when it is a sensible length; otherwise the first eight words.
  const clause = clean.split(/[,;:.!?]/)[0].trim();
  const n = clause.split(/\s+/).length;
  if (n >= 3 && n <= 12) return clause;
  return `${clean.split(/\s+/).slice(0, 8).join(" ").replace(/[,;:.!?]+$/, "")}…`;
}

// "Genesis 6", "Psalm 23", and plain "Obadiah" for a book of one chapter.
function chapterName(book: string, chapter: number) {
  if (textOf(book).chapters.length === 1) return book;
  return `${book === "Psalms" ? "Psalm" : book} ${chapter}`;
}

// The chapters a unit covers, in words: "Genesis 6–9", "Psalm 119", "Obadiah".
function unitSpan(u: Unit) {
  if (textOf(u.book).chapters.length === 1) return u.book;
  return u.to > u.from ? `${u.book} ${u.from}${en}${u.to}` : chapterName(u.book, u.from);
}

// A unit's title with the chapters it covers, unless the title already names them.
const unitTitle = (u: Unit) => (/\d/.test(u.title) ? u.title : `${u.title} (${unitSpan(u)})`);

// A whole chapter as one lesson of plain text, in pages when it is long.
function chapterHtml(verses: Verse[]) {
  const pages: Verse[][] = [];
  for (let i = 0; i < verses.length; i += VERSES_PER_PAGE) pages.push(verses.slice(i, i + VERSES_PER_PAGE));
  // A few verses left over join the page before them.
  if (pages.length > 1 && pages[pages.length - 1].length < 10) pages[pages.length - 2].push(...pages.pop()!);
  return pages.map((p) => `<div class="scripture">${p.map(verseHtml).join("")}</div>`).join(PAGE_BREAK);
}

// One passage as a lesson: its verses, then the study material written for it.
// A long passage, such as a whole chapter, is turned in pages like plain text,
// and the study material follows the last of them.
function passageHtml(verses: Verse[], where: string, p: Passage) {
  const mine = verses.filter((v) => Number(v.verse) >= p.from && Number(v.verse) <= p.to);
  if (mine.length !== p.to - p.from + 1) fail(`${where}: verses ${p.from}${en}${p.to} are not all in the text.`);
  const terms = p.terms ?? [];
  return [
    chapterHtml(mine),
    `<h2 class="summary">Summary</h2><p>${esc(p.summary)}</p>`,
    `<h2 class="reflect">For reflection</h2><ol class="reflect">${p.reflect.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>`,
    terms.length
      ? `<section class="glossary"><h2>Key Terms</h2><dl>${terms.map((t) => `<dt>${esc(t.term)}</dt><dd>${esc(t.meaning)}</dd>`).join("")}</dl></section>`
      : "",
  ].join("\n");
}

// The lessons one chapter of the Bible should have.
function lessonsFor(book: string, chapter: number, unit: number): Wanted[] {
  const verses = textOf(book).chapters[chapter - 1].verses;
  const key = `kjv/${bookKey(book)}/${chapter}`;
  const study = studyOf(book);
  if (!study) {
    return [{ key, unit, title: `${chapterName(book, chapter)} · ${openingWords(verses[0].text)}`, content: chapterHtml(verses), summary: Prisma.DbNull }];
  }
  const passages = study.chapters[chapter - 1].passages;
  // Every verse of the chapter must fall in exactly one passage, in order.
  let next = 1;
  for (const p of passages) {
    if (p.from !== next || p.to < p.from) fail(`${book} ${chapter}: passage "${p.title}" should start at verse ${next}.`);
    next = p.to + 1;
  }
  if (next - 1 !== verses.length) fail(`${book} ${chapter} has ${verses.length} verses but its passages end at ${next - 1}.`);
  // A chapter studied whole, with one summary and set of questions, stays a single lesson.
  const whole = passages.length === 1;
  return passages.map((p, i) => {
    const content = passageHtml(verses, `${book} ${chapter}`, p);
    const minutes = Math.max(1, Math.round(htmlToText(content).split(/\s+/).length / WORDS_PER_MINUTE));
    return {
      key: whole ? key : `${key}/${p.from}-${p.to}`,
      inherits: i === 0 && !whole ? key : undefined, // the undivided chapter, if that is what is there now
      unit,
      title: whole ? `${chapterName(book, chapter)} · ${p.title}` : `${book} ${chapter}:${p.from}${p.to > p.from ? `${en}${p.to}` : ""} · ${p.title}`,
      content,
      summary: { source: "objectives", lead: p.lead, points: p.points, minutes },
    };
  });
}

async function importCourse(c: OutlineCourse) {
  const data = { title: `${c.title} (KJV)`, sourceBook: KJV_SOURCE, license: KJV_LICENSE, attributionUrl: "", publisher: KJV_PUBLISHER };
  const course = await prisma.course.upsert({ where: { slug: c.slug }, update: data, create: { slug: c.slug, ...data } });

  // What the course should hold.
  const wanted: Wanted[] = [];
  for (const [i, u] of c.units.entries()) {
    if (u.from < 1 || u.to > textOf(u.book).chapters.length || u.to < u.from) fail(`${c.title}: unit "${u.title}" names chapters ${u.book} does not have.`);
    for (let ch = u.from; ch <= u.to; ch++) wanted.push(...lessonsFor(u.book, ch, i + 1));
  }

  // Its units, kept by their place. Units beyond the last are dealt with once the lessons have moved.
  const unitIds: number[] = [];
  for (const [i, u] of c.units.entries()) {
    const title = unitTitle(u);
    const mod = await prisma.module.upsert({
      where: { courseId_position: { courseId: course.id, position: i + 1 } },
      update: { title },
      create: { courseId: course.id, position: i + 1, title },
    });
    unitIds.push(mod.id);
  }

  // The lessons already in the database for these chapters, wherever they now sit.
  const keys = wanted.flatMap((w) => (w.inherits ? [w.key, w.inherits] : [w.key]));
  const found = await prisma.lesson.findMany({ where: { sourceUrl: { in: keys } }, select: { id: true, sourceUrl: true, moduleId: true } });
  const byKey = new Map(found.map((l) => [l.sourceUrl, l]));
  const place = new Map(wanted.map((w) => [w.key, w.unit]));
  for (const w of wanted) if (w.inherits && !byKey.has(w.key)) place.set(w.inherits, w.unit);

  // Exams and forum threads follow the chapter they were made for into its new unit.
  const oldModules = await prisma.module.findMany({
    where: { OR: [{ courseId: course.id }, { id: { in: found.map((l) => l.moduleId) } }] },
    select: { id: true, lessons: { select: { sourceUrl: true }, orderBy: { position: "asc" } }, _count: { select: { assessments: true, forumThreads: true } } },
  });
  for (const m of oldModules) {
    if (m._count.assessments + m._count.forumThreads === 0) continue;
    const unit = m.lessons.map((l) => place.get(l.sourceUrl)).find((u) => u !== undefined);
    const target = unit ? unitIds[unit - 1] : undefined;
    if (!target || target === m.id) continue;
    await prisma.assessment.updateMany({ where: { moduleId: m.id }, data: { moduleId: target } });
    await prisma.forumThread.updateMany({ where: { moduleId: m.id }, data: { moduleId: target } });
  }

  // Lift every lesson out of the way, so none collides with another as they are set in place.
  const lifted = [...new Set([...unitIds, ...found.map((l) => l.moduleId)])];
  await prisma.$executeRaw`UPDATE "Lesson" SET "position" = -"id" WHERE "moduleId" IN (${Prisma.join(lifted)})`;

  const nextPlace = new Map<number, number>();
  const kept = new Set<number>();
  for (const w of wanted) {
    const position = (nextPlace.get(w.unit) ?? 0) + 1;
    nextPlace.set(w.unit, position);
    const searchText = htmlToText(w.content);
    const lesson = { moduleId: unitIds[w.unit - 1], position, title: w.title, sourceUrl: w.key, content: w.content, searchText, summary: w.summary };
    const existing = byKey.get(w.key) ?? (w.inherits ? byKey.get(w.inherits) : undefined);
    if (existing) {
      await prisma.lesson.update({ where: { id: existing.id }, data: lesson });
      kept.add(existing.id);
    } else {
      kept.add((await prisma.lesson.create({ data: lesson, select: { id: true } })).id);
    }
  }
  // Anything still lifted in this course's units is a lesson the outline no longer has.
  await prisma.lesson.deleteMany({ where: { moduleId: { in: unitIds }, position: { lt: 0 }, id: { notIn: [...kept] } } });

  // Units beyond the last: empty now, unless they hold lessons this script did not make.
  const extra = await prisma.module.findMany({
    where: { courseId: course.id, position: { gt: c.units.length } },
    select: { id: true, position: true, _count: { select: { lessons: true, assessments: true } } },
  });
  for (const m of extra) {
    if (m._count.lessons + m._count.assessments > 0) console.warn(`  ${data.title}: old chapter ${m.position} still holds lessons or exams and was left in place.`);
    else await prisma.module.delete({ where: { id: m.id } });
  }

  // Session plans, each attached to the units that cover its chapters.
  const quote = (book: string, ref: string) => {
    const m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(ref);
    if (!m) fail(`${book}: key verse "${ref}" should look like 1:16 or 1:16-17.`);
    const [ch, a, b] = [Number(m[1]), Number(m[2]), Number(m[3] ?? m[2])];
    const verses = (textOf(book).chapters[ch - 1]?.verses ?? []).filter((v) => Number(v.verse) >= a && Number(v.verse) <= b);
    if (verses.length !== b - a + 1) fail(`${book}: key verse ${ref} is not in the text.`);
    return { ref: `${book} ${ch}:${a}${b > a ? `${en}${b}` : ""}`, text: verses.map((v) => v.text).join(" ") };
  };
  let plans = 0;
  for (const book of [...new Set(c.units.map((u) => u.book))]) {
    for (const { title, fromChapter, toChapter, keyVerse, ...rest } of studyOf(book)?.plans ?? []) {
      const covers = (ch: number) => c.units.findIndex((u) => u.book === book && u.from <= ch && ch <= u.to) + 1;
      const [fromUnit, toUnit] = [covers(fromChapter), covers(toChapter)];
      if (!fromUnit || !toUnit) fail(`${book}: plan "${title}" names chapters the book does not have.`);
      const plan = { ...rest, ...(keyVerse ? { keyVerse: quote(book, keyVerse) } : {}) } as Prisma.InputJsonValue;
      plans++;
      await prisma.lessonPlan.upsert({
        where: { courseId_position: { courseId: course.id, position: plans } },
        update: { title, fromChapter: fromUnit, toChapter: toUnit, plan },
        create: { courseId: course.id, position: plans, title, fromChapter: fromUnit, toChapter: toUnit, plan },
      });
    }
  }
  await prisma.lessonPlan.deleteMany({ where: { courseId: course.id, position: { gt: plans } } });

  const chapters = c.units.reduce((n, u) => n + u.to - u.from + 1, 0);
  console.log(`${data.title}: ${c.units.length} ${c.units.length === 1 ? "unit" : "units"}, ${chapters} ${chapters === 1 ? "chapter" : "chapters"}, ${wanted.length} lessons${plans ? `, ${plans} session plans` : ""}.`);
  return course.id;
}

// Books that used to be courses of their own and now share one. Whoever had the
// old course is given the shared one, and the old course, now empty, is removed.
async function retire(outline: OutlineCourse[]) {
  const current = new Set(outline.map((c) => c.slug));
  const old = await prisma.course.findMany({
    where: { publisher: KJV_PUBLISHER, slug: { notIn: [...current] } },
    select: { id: true, slug: true, title: true, enrollments: { select: { learnerId: true } }, _count: { select: { classrooms: true } }, modules: { select: { _count: { select: { lessons: true, assessments: true } } } } },
  });
  for (const o of old) {
    const book = o.title.replace(/\s*\(KJV\)$/, "");
    const home = outline.find((c) => c.units.some((u) => u.book === book));
    const into = home ? await prisma.course.findUnique({ where: { slug: home.slug }, select: { id: true, title: true } }) : null;
    if (!into) continue;
    await prisma.enrollment.createMany({ data: o.enrollments.map((e) => ({ learnerId: e.learnerId, courseId: into.id })), skipDuplicates: true });
    const holds = o.modules.reduce((n, m) => n + m._count.lessons + m._count.assessments, 0);
    if (o._count.classrooms > 0 || holds > 0) {
      console.warn(`  ${o.title} was left in place because it still has ${o._count.classrooms > 0 ? "a classroom" : "lessons or exams"}. Its text is now in ${into.title}.`);
      continue;
    }
    await prisma.course.delete({ where: { id: o.id } });
    console.log(`  ${o.title} is now part of ${into.title}.`);
  }
}

async function main() {
  const outline: OutlineCourse[] = JSON.parse(readFileSync(path.join(ROOT, "outline.json"), "utf8"));
  // Every chapter of every book must be in exactly one unit.
  const seen = new Map<string, number[]>();
  for (const c of outline) for (const u of c.units) for (let ch = u.from; ch <= u.to; ch++) seen.set(u.book, [...(seen.get(u.book) ?? []), ch]);
  for (const [book, chapters] of seen) {
    const n = textOf(book).chapters.length;
    if (chapters.length !== n || chapters.some((ch, i) => ch !== i + 1)) fail(`The outline does not cover ${book} chapter by chapter, once each (${n} chapters).`);
  }
  for (const c of outline) await importCourse(c);
  await retire(outline);
  console.log(`${outline.length} courses. Assign them to accounts under Administration, Accounts, as with any other course.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
