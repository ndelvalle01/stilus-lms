import { readFileSync } from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/db";
import { PAGE_BREAK } from "../lib/paging";

const BOOK_DIR = "/data/openstax-lms/content/osbooks-astronomy";

// About one single-spaced printed page. Pages break between blocks, never inside one.
const WORDS_PER_PAGE = 500;
const MIN_LAST_PAGE = 150; // a shorter final page is folded into the one before it

// preserveOrder keeps text and tags in reading order, which mixed
// content like "some <emphasis>italic</emphasis> words" requires.
const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "",
  trimValues: false,
  parseTagValue: false,
});

type Node = Record<string, any>;
type Ctx = { parent: string; level: number; inHead: boolean; alt: string };

const unknown = new Map<string, number>();

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attr(name: string, value: unknown): string {
  return value ? ` ${name}="${esc(String(value))}"` : "";
}

const tagOf = (node: Node) => Object.keys(node).find((k) => k !== ":@")!;

function render(nodes: Node[], ctx: Ctx): string {
  return nodes.map((n) => renderNode(n, ctx)).join("");
}

function renderNode(node: Node, ctx: Ctx): string {
  if ("#text" in node) return esc(String(node["#text"]));

  const tag = tagOf(node);
  const a: Record<string, string> = node[":@"] ?? {};
  const kids = (change: Partial<Ctx> = {}) =>
    render(node[tag], { ...ctx, parent: tag, ...change });
  const id = attr("id", a.id);

  // MathML: drop the "m:" prefix and pass everything else through.
  if (tag.startsWith("m:")) {
    const name = tag.slice(2);
    const attrs = Object.entries(a)
      .filter(([k]) => !k.startsWith("xmlns"))
      .map(([k, v]) => attr(k, v))
      .join("");
    return `<${name}${attrs}>${kids()}</${name}>`;
  }

  switch (tag) {
    case "document":
    case "content":
    case "tgroup":
      return tag === "tgroup" ? `<table>${kids()}</table>` : kids();
    case "metadata":
    case "colspec":
      return "";
    case "title":
      if (ctx.parent === "document") return "";
      if (ctx.parent === "section") return `<h${ctx.level}>${kids()}</h${ctx.level}>`;
      return `<div class="title">${kids()}</div>`;
    case "section":
      return `<section${id}${attr("class", a.class)}>${kids({ level: Math.min(ctx.level + 1, 6) })}</section>`;
    case "para":
      return `<p${id}>${kids()}</p>`;
    case "emphasis": {
      const effect = a.effect ?? "bold";
      const el = effect === "bold" ? "strong" : effect === "underline" ? "u" : "em";
      return `<${el}>${kids()}</${el}>`;
    }
    case "term":
      return ctx.parent === "definition" ? `<dt${id}>${kids()}</dt>` : `<dfn${id}>${kids()}</dfn>`;
    case "link": {
      const body = kids() || "(reference)";
      if (a.url) return `<a href="${esc(a.url)}" target="_blank" rel="noopener">${body}</a>`;
      if (a["target-id"] && !a.document) return `<a href="#${esc(a["target-id"])}">${body}</a>`;
      return `<span class="xref"${attr("data-module", a.document)}${attr("data-target", a["target-id"])}>${body}</span>`;
    }
    case "figure":
      return `<figure${id}>${kids()}</figure>`;
    case "media":
      return kids({ alt: a.alt ?? "" });
    case "image":
      return `<img src="/book-media/${esc(path.basename(a.src ?? ""))}" alt="${esc(ctx.alt)}" loading="lazy">`;
    case "caption":
      return `<figcaption>${kids()}</figcaption>`;
    case "list": {
      const el = a["list-type"] === "enumerated" ? "ol" : "ul";
      return `<${el}${id}>${kids()}</${el}>`;
    }
    case "item":
      return `<li>${kids()}</li>`;
    case "note":
      return `<aside${id} class="note"${attr("data-kind", a.class)}>${kids()}</aside>`;
    case "example":
    case "exercise":
    case "problem":
    case "equation":
      return `<div${id} class="${tag}">${kids()}</div>`;
    case "label":
      return `<span class="label">${kids()}</span>`;
    case "quote":
      return `<blockquote${id}>${kids()}</blockquote>`;
    case "footnote":
      return `<small class="footnote"> (${kids()})</small>`;
    case "newline":
      return "<br>";
    case "sup":
    case "sub":
      return `<${tag}>${kids()}</${tag}>`;
    case "table":
      return `<figure${id} class="table">${kids()}</figure>`;
    case "thead":
      return `<thead>${kids({ inHead: true })}</thead>`;
    case "tbody":
      return `<tbody>${kids({ inHead: false })}</tbody>`;
    case "row":
      return `<tr>${kids()}</tr>`;
    case "entry":
      return ctx.inHead ? `<th>${kids()}</th>` : `<td>${kids()}</td>`;
    case "glossary":
      return `<section class="glossary"><h2>Key Terms</h2><dl>${kids()}</dl></section>`;
    case "definition":
      return kids();
    case "meaning":
      return `<dd>${kids()}</dd>`;
    default:
      unknown.set(tag, (unknown.get(tag) ?? 0) + 1);
      return `<span data-unknown="${esc(tag)}">${kids()}</span>`;
  }
}

// Turns a lesson into a flat list of blocks (headings, paragraphs, figures, tables...).
// Sections are opened up so a page break can fall between any two blocks inside them.
function blocks(nodes: Node[], ctx: Ctx): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    if ("#text" in node) {
      const t = String(node["#text"]);
      if (t.trim()) out.push(`<p>${esc(t)}</p>`);
      continue;
    }
    const tag = tagOf(node);
    if (tag !== "section") {
      const html = renderNode(node, ctx);
      if (html.trim()) out.push(html);
      continue;
    }
    const a: Record<string, string> = node[":@"] ?? {};
    const level = Math.min(ctx.level + 1, 6);
    const inner = { ...ctx, parent: "section", level };
    const children: Node[] = node[tag];
    const title = children.find((k) => "title" in k);
    if (title) {
      const text = render(title.title, { ...inner, parent: "title" });
      out.push(`<h${level}${attr("id", a.id)}${attr("class", a.class)}>${text}</h${level}>`);
    } else if (a.id) {
      out.push(`<div${attr("id", a.id)}></div>`);
    }
    out.push(...blocks(children.filter((k) => k !== title), inner));
  }
  return out;
}

const wordCount = (html: string) =>
  html.replace(/<[^>]*>/g, " ").split(/\s+/).filter(Boolean).length;
const isHeading = (block: string) => /^<h[1-6][\s>]/.test(block);
const total = (list: string[]) => list.reduce((n, b) => n + wordCount(b), 0);

function paginate(list: string[]): string[] {
  const pages: string[][] = [];
  let page: string[] = [];
  let count = 0;
  for (const block of list) {
    // Break when the page is full, or a little early if a new section is starting.
    const full =
      count >= WORDS_PER_PAGE || (isHeading(block) && count >= WORDS_PER_PAGE * 0.6);
    if (page.length > 0 && full) {
      const carry: string[] = []; // a heading stays with the text that follows it
      while (page.length > 0 && isHeading(page[page.length - 1])) carry.unshift(page.pop()!);
      if (page.length > 0) pages.push(page);
      page = carry;
      count = total(carry);
    }
    page.push(block);
    count += wordCount(block);
  }
  if (page.length > 0) pages.push(page);

  if (pages.length > 1 && total(pages[pages.length - 1]) < MIN_LAST_PAGE) {
    const last = pages.pop()!;
    pages[pages.length - 1].push(...last);
  }
  return pages.map((p) => p.join("\n"));
}

// A link to something that landed on another page of the same lesson
// is pointed at that page: href="#fig-2" becomes href="?page=3#fig-2".
function linkAcrossPages(pages: string[]): string[] {
  const where = new Map<string, number>();
  pages.forEach((html, i) => {
    for (const m of html.matchAll(/\sid="([^"]+)"/g)) where.set(m[1], i + 1);
  });
  return pages.map((html, i) =>
    html.replace(/href="#([^"]+)"/g, (whole, id) => {
      const p = where.get(id);
      return p && p !== i + 1 ? `href="?page=${p}#${id}"` : whole;
    })
  );
}

async function main() {
  const lessons = await prisma.lesson.findMany();
  const base: Ctx = { parent: "content", level: 1, inHead: false, alt: "" };
  let pageTotal = 0;
  let multi = 0;
  let longest = { title: "", pages: 0 };

  for (const lesson of lessons) {
    const xml = readFileSync(path.join(BOOK_DIR, lesson.sourceUrl), "utf8");
    const parsed: Node[] = parser.parse(xml);
    const doc: Node[] = parsed.find((n) => "document" in n)?.document ?? [];
    const content: Node[] = doc.find((n) => "content" in n)?.content ?? [];
    const glossaries = doc.filter((n) => "glossary" in n);

    const list = [...blocks(content, base), ...glossaries.map((g) => renderNode(g, base))];
    const pages = linkAcrossPages(paginate(list));

    await prisma.lesson.update({
      where: { id: lesson.id },
      data: { content: pages.join(`\n${PAGE_BREAK}\n`) },
    });
    pageTotal += pages.length;
    if (pages.length > 1) multi++;
    if (pages.length > longest.pages) longest = { title: lesson.title, pages: pages.length };
  }

  console.log(`Converted ${lessons.length} lessons into ${pageTotal} pages`);
  console.log(`${multi} lessons span more than one page; longest: "${longest.title}" (${longest.pages} pages)`);
  if (unknown.size === 0) console.log("No unknown tags");
  else console.log("Unknown tags:", Object.fromEntries(unknown));
}

main().finally(() => prisma.$disconnect());
