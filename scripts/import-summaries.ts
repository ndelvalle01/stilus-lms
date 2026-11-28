import { readFileSync } from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/db";
import { bookDir, bookFromArgs } from "../lib/books";

const BOOK = bookFromArgs();
const BOOK_DIR = bookDir(BOOK);
const WORDS_PER_MINUTE = 200;
const MAX_LEAD_WORDS = 60;
const MAX_POINTS = 6;

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "",
  trimValues: false,
  parseTagValue: false,
});

type Node = Record<string, any>;
const isText = (n: Node) => "#text" in n;
const tagOf = (n: Node) => Object.keys(n).find((k) => k !== ":@")!;
const kids = (n: Node): Node[] => (isText(n) ? [] : n[tagOf(n)]);
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

// All the words inside a set of nodes, with the tags dropped.
function text(nodes: Node[]): string {
  return nodes.map((n) => (isText(n) ? String(n["#text"]) : text(kids(n)))).join("");
}

// Every node with this tag, at any depth, in reading order.
function findAll(nodes: Node[], tag: string): Node[] {
  return nodes.flatMap((n) =>
    isText(n) ? [] : [...(tagOf(n) === tag ? [n] : []), ...findAll(kids(n), tag)]
  );
}

// Body paragraphs only: skips notes, examples, and exercises.
function proseParas(nodes: Node[]): Node[] {
  return nodes.flatMap((n) => {
    if (isText(n)) return [];
    if (tagOf(n) === "para") return [n];
    return tagOf(n) === "section" ? proseParas(kids(n)) : [];
  });
}

function objectives(nodes: Node[]) {
  const points = findAll(nodes, "item").map((i) => clean(text(kids(i)))).filter(Boolean);
  const paras = clean(findAll(nodes, "para").map((p) => text(kids(p))).join(" "));
  const loose = clean(nodes.filter(isText).map((n) => String(n["#text"])).join(" "));
  return { lead: paras || loose, points };
}

function opening(s: string): string {
  const sentences = s.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [s];
  const words = clean(sentences.slice(0, 2).join(" ")).split(" ");
  return words.length > MAX_LEAD_WORDS ? `${words.slice(0, MAX_LEAD_WORDS).join(" ")}…` : words.join(" ");
}

async function main() {
  const lessons = await prisma.lesson.findMany({
    where: { module: { course: { slug: BOOK } } },
    select: { id: true, sourceUrl: true },
  });
  const counts: Record<string, number> = { objectives: 0, extract: 0, none: 0 };

  for (const lesson of lessons) {
    const parsed: Node[] = parser.parse(readFileSync(path.join(BOOK_DIR, lesson.sourceUrl), "utf8"));
    const doc: Node[] = parsed.find((n) => "document" in n)?.document ?? [];
    const content: Node[] = doc.find((n) => "content" in n)?.content ?? [];
    const metadata: Node[] = doc.find((n) => "metadata" in n)?.metadata ?? [];

    // Source 1: learning objectives, kept either in the abstract or in a marked section.
    const abstract: Node[] = metadata.find((n) => "md:abstract" in n)?.["md:abstract"] ?? [];
    const marked = findAll(content, "section").find((s) =>
      String(s[":@"]?.class ?? "").includes("learning-objectives")
    );
    let source = "objectives";
    let { lead, points } = objectives(abstract);
    if (!lead && points.length === 0 && marked) ({ lead, points } = objectives(kids(marked)));

    // Source 2: the opening of the lesson and its section headings.
    if (!lead && points.length === 0) {
      source = "extract";
      const first = proseParas(content)[0];
      lead = first ? opening(clean(text(kids(first)))) : "";
      points = content
        .filter((n) => !isText(n) && tagOf(n) === "section")
        .map((s) => clean(text(kids(s).filter((k) => "title" in k))))
        .filter(Boolean)
        .slice(0, MAX_POINTS);
    }

    if (!lead && points.length === 0) {
      counts.none++;
      continue;
    }
    const words = clean(text(content)).split(" ").length;
    const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));

    await prisma.lesson.update({
      where: { id: lesson.id },
      data: { summary: { source, lead, points, minutes } },
    });
    counts[source]++;
  }
  console.log(`${BOOK}: summaries for ${lessons.length} lessons:`, counts);
}

main().finally(() => prisma.$disconnect());
