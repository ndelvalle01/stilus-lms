import { readFileSync } from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/db";
import { PAGE_BREAK } from "../lib/paging";
import { bookDir, bookFromArgs } from "../lib/books";
import { htmlToText } from "../lib/text";

const BOOK = bookFromArgs();
const BOOK_DIR = bookDir(BOOK);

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
type Ctx = {
  parent: string;
  level: number;
  inHead: boolean;
  alt: string;
  cols: string[]; // column names of the table being rendered
  aligns: string[]; // column alignments of the math table being rendered
  align: string; // alignment of the math table cell being rendered
  worked: boolean; // inside a worked example, where solutions start open
  flat: boolean; // inside a formula row with nothing tall in it, so brackets stay text-sized
};

const unknown = new Map<string, number>();

// Some books do not contain their practice questions: the source only points at
// OpenStax's online exercise bank. Those pointers are counted and left out.
let banked = 0;
const isBankLink = (a: Record<string, string>) => /^#(ost\/api\/ex|exercise\/)/.test(String(a.url ?? ""));

// Links from one lesson to another. While converting, such a link is written as
// href="xref:m12345#id"; once every lesson is converted and it is known which page
// each target landed on, those are rewritten to real addresses (see main).
let lessonByModule = new Map<string, { id: number; title: string }>();
const otherTargets = new Map<string, Map<string, string>>();

// What the ids in another lesson's source file point at, read once per file.
function targetsIn(moduleId: string): Map<string, string> {
  let found = otherTargets.get(moduleId);
  if (!found) {
    const parsed: Node[] = parser.parse(readFileSync(path.join(BOOK_DIR, "modules", moduleId, "index.cnxml"), "utf8"));
    const doc: Node[] = parsed.find((n) => "document" in n)?.document ?? [];
    found = collectTargets(doc.find((n) => "content" in n)?.content ?? []);
    otherTargets.set(moduleId, found);
  }
  return found;
}

// What each id in the lesson being converted points at ("the figure", "the table"...),
// used as the text of a link the source leaves empty.
let targets = new Map<string, string>();

const TARGET_NAMES: Record<string, string> = {
  figure: "the figure",
  table: "the table",
  example: "the example",
  equation: "the equation",
  exercise: "the exercise",
  section: "the section",
  note: "the note",
};

function collectTargets(nodes: Node[], found = new Map<string, string>()): Map<string, string> {
  for (const node of nodes) {
    if ("#text" in node) continue;
    const tag = tagOf(node);
    const a: Record<string, string> = node[":@"] ?? {};
    if (a.id && TARGET_NAMES[tag]) {
      found.set(a.id, tag === "note" && a.class === "theorem" ? "the theorem" : TARGET_NAMES[tag]);
    }
    if (!isMath(tag)) collectTargets(node[tag], found);
  }
  return found;
}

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

// Removes the indentation a code listing only has because of how the book's file is laid out.
function dedent(code: string): string {
  const lines = code.replace(/\u00a0/g, " ").replace(/\t/g, "    ").split("\n");
  while (lines.length > 0 && !lines[0].trim()) lines.shift();
  while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
  const indents = lines.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length);
  const cut = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(cut).trimEnd()).join("\n");
}

const ALIGNS = ["left", "center", "right"];
const LIST_TYPES: Record<string, string> = {
  "lower-alpha": "a",
  "upper-alpha": "A",
  "lower-roman": "i",
  "upper-roman": "I",
};

// MathML: drop the "m:" prefix and pass the rest through, with four fixes
// for browsers, which implement MathML Core rather than full MathML:
//   - <mfenced> is not in Core, so it is rewritten as brackets in an <mrow>
//   - column alignment in math tables is also written as CSS
//   - math inside an <equation> is displayed on its own line
//   - brackets only stretch around tall content such as fractions; stretchy
//     brackets around ordinary symbols are drawn spaced out, as f ( x )
// MathML usually carries an "m:" prefix, but some books use "mml:" or none at all.
const MATH_TAGS = new Set(
  ("math mi mn mo mtext mspace mrow mfrac msqrt mroot mstyle mpadded mphantom mfenced menclose " +
    "msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd").split(" ")
);
const isMath = (tag: string) => /^(m|mml):/.test(tag) || MATH_TAGS.has(tag);
const mathName = (tag: string) => tag.replace(/^(m|mml):/, "");

const TALL = ["mfrac", "munder", "mover", "munderover", "mtable"];
const BRACKETS = "()[]{}|";

function hasTall(nodes: Node[]): boolean {
  return nodes.some(
    (n) => !("#text" in n) && (TALL.includes(mathName(tagOf(n))) || hasTall(n[tagOf(n)]))
  );
}

function renderMath(node: Node, tag: string, a: Record<string, string>, ctx: Ctx): string {
  const name = mathName(tag);
  const children: Node[] = node[tag];
  const flat = !hasTall(children);
  const inner = (change: Partial<Ctx> = {}) =>
    render(children, { ...ctx, parent: tag, flat, ...change });
  const elements = children.filter((k) => !("#text" in k));

  if (name === "mfenced") {
    const open = a.open ?? "(";
    const close = a.close ?? ")";
    const sep = a.separators === undefined ? "," : a.separators.trim().charAt(0);
    const fixed = flat ? ' stretchy="false"' : "";
    const mo = (s: string, extra = "") => (s ? `<mo${extra}>${esc(s)}</mo>` : "");
    const parts = elements.map((k) => renderNode(k, { ...ctx, parent: tag, flat }));
    return `<mrow>${mo(open, fixed)}${parts.join(mo(sep))}${mo(close, fixed)}</mrow>`;
  }

  if (name === "menclose") {
    // Not in MathML Core. Long division becomes a bracket and an overline;
    // strikes and boxes become classes styled in globals.css.
    const notations = (a.notation ?? "longdiv").split(/\s+/).filter(Boolean);
    if (notations.includes("longdiv")) {
      return `<mrow><mo stretchy="false">)</mo><mrow style="border-top:1px solid;padding:0 0.2em">${inner()}</mrow></mrow>`;
    }
    const classes = notations.map((n) => `enclose-${n.replace(/[^a-z]/g, "")}`).join(" ");
    return `<mrow class="${classes}">${inner()}</mrow>`;
  }

  // fontweight and fontstyle are old MathML attributes that browsers ignore.
  const font = [
    a.fontweight ? `font-weight:${a.fontweight}` : "",
    a.fontstyle ? `font-style:${a.fontstyle}` : "",
  ].filter(Boolean);
  let attrs = Object.entries(a)
    .filter(([k]) => !k.startsWith("xmlns") && k !== "fontweight" && k !== "fontstyle")
    .map(([k, v]) => attr(k, v))
    .join("");
  if (font.length > 0 && name !== "mtd") attrs += ` style="${esc(font.join(";"))}"`;
  let body: string;

  if (name === "math") {
    if (ctx.parent === "equation" && !a.display) attrs += ' display="block"';
    body = inner();
  } else if (name === "mo") {
    body = inner();
    const symbol = body.trim();
    if (!a.stretchy && ctx.flat && symbol.length === 1 && BRACKETS.includes(symbol)) {
      attrs += ' stretchy="false"';
    }
  } else if (name === "mtable") {
    const aligns = (a.columnalign ?? "").split(/\s+/).filter((x) => ALIGNS.includes(x));
    body = inner({ aligns, align: "" });
  } else if (name === "mtr") {
    // Each cell is told which column it is in, so it can pick up the table's alignment.
    body = elements
      .map((cell, i) => {
        const align = ctx.aligns[Math.min(i, ctx.aligns.length - 1)] ?? "";
        return renderNode(cell, { ...ctx, parent: tag, flat, align });
      })
      .join("");
  } else if (name === "mtd") {
    const align = ALIGNS.includes(a.columnalign) ? a.columnalign : ctx.align;
    if (align) attrs += ` style="text-align:${align}"`;
    body = inner({ aligns: [], align: "" });
  } else {
    body = inner();
  }
  return `<${name}${attrs}>${body}</${name}>`;
}

function renderNode(node: Node, ctx: Ctx): string {
  if ("#text" in node) return esc(String(node["#text"]));

  const tag = tagOf(node);
  const a: Record<string, string> = node[":@"] ?? {};
  const kids = (change: Partial<Ctx> = {}) =>
    render(node[tag], { ...ctx, parent: tag, ...change });
  const id = attr("id", a.id);

  if (isMath(tag)) return renderMath(node, tag, a, ctx);

  // A few book tags are written with a "c:" prefix; they mean the same as without it.
  switch (tag.replace(/^c:/, "")) {
    case "document":
    case "content":
      return kids();
    case "tgroup": {
      const cols = (node[tag] as Node[])
        .filter((k) => "colspec" in k)
        .map((k) => String(k[":@"]?.colname ?? ""));
      return `<table>${kids({ cols })}</table>`;
    }
    case "metadata":
    case "colspec":
      return "";
    case "title":
      if (ctx.parent === "document") return "";
      if (ctx.parent === "section") return `<h${ctx.level}>${kids()}</h${ctx.level}>`;
      // Some books title every solution "Solution", which the show/hide label already says.
      if (ctx.parent === "solution" && kids().trim().toLowerCase() === "solution") return "";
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
      if (isBankLink(a)) {
        banked++;
        return "";
      }
      const own = kids();
      // A marker tying an exercise to a learning objective; it has no text of its own.
      if (!own && a.class === "lo-reference") return "";
      // A link into another lesson of this book.
      const dest = a.document ? lessonByModule.get(a.document) : undefined;
      if (dest && a.document) {
        const target = a["target-id"];
        const text = own || (target && targetsIn(a.document).get(target)) || esc(dest.title);
        return `<a href="xref:${a.document}${target ? `#${esc(target)}` : ""}">${text}</a>`;
      }
      const body = own || (!a.document && targets.get(a["target-id"])) || "(reference)";
      if (a.url) return `<a href="${esc(a.url)}" target="_blank" rel="noopener">${body}</a>`;
      if (a["target-id"] && !a.document) return `<a href="#${esc(a["target-id"])}">${body}</a>`;
      return `<span class="xref"${attr("data-module", a.document)}${attr("data-target", a["target-id"])}>${body}</span>`;
    }
    case "figure":
      return `<figure${id}>${kids()}</figure>`;
    case "subfigure":
      return `<div${id} class="subfigure">${kids()}</div>`;
    case "media":
      return kids({ alt: a.alt ?? "" });
    case "image":
      // The book is named so the right file is served when two books share a file name.
      // The file name is encoded so names with spaces, "&" or "#" still load.
      return `<img src="/book-media/${encodeURIComponent(path.basename(a.src ?? ""))}?b=${BOOK}" alt="${esc(ctx.alt)}" loading="lazy">`;
    case "caption":
      return `<figcaption>${kids()}</figcaption>`;
    case "list": {
      const el = a["list-type"] === "enumerated" ? "ol" : "ul";
      const type = el === "ol" ? LIST_TYPES[a["number-style"]] : undefined;
      const marker =
        a["list-type"] === "labeled-item" || a["bullet-style"] === "none"
          ? "none"
          : a["bullet-style"] === "open-circle"
            ? "circle"
            : "";
      const style = marker ? `list-style-type:${marker}` : "";
      return `<${el}${id}${attr("class", a.class)}${attr("type", type)}${attr("start", a["start-value"])}${attr("style", style)}>${kids()}</${el}>`;
    }
    case "item":
      return `<li>${kids()}</li>`;
    case "note": {
      // An activity box whose questions are all in the exercise bank says so in place.
      const before = banked;
      const inner = kids();
      const gone =
        banked > before && !inner.includes('class="exercise"')
          ? `<p class="bank-inline">The questions for this activity are in OpenStax's online exercise bank.</p>`
          : "";
      return `<aside${id} class="note"${attr("data-kind", a.class)}>${inner}${gone}</aside>`;
    }
    case "example":
      return `<div${id} class="example">${kids({ worked: true })}</div>`;
    case "exercise": {
      // An exercise that was only a pointer to the exercise bank has nothing left to show.
      const before = banked;
      const inner = kids();
      if (banked > before && !/<img|<math/.test(inner) && !inner.replace(/<[^>]*>/g, "").trim()) return "";
      return `<div${id} class="exercise">${inner}</div>`;
    }
    case "problem":
    case "equation":
      return `<div${id} class="${tag}">${kids()}</div>`;
    case "solution":
      // Practice problems hide their solution until asked; worked examples show it.
      return `<details${id} class="solution"${ctx.worked ? " open" : ""}><summary>Solution</summary>${kids()}</details>`;
    case "commentary": {
      const summary = a.type === "hint" ? "Hint" : "Commentary";
      return `<details${id} class="commentary"><summary>${summary}</summary>${kids()}</details>`;
    }
    case "label":
      return `<span class="label">${kids()}</span>`;
    case "quote":
      return `<blockquote${id}>${kids()}</blockquote>`;
    case "footnote":
      return `<small class="footnote"> (${kids()})</small>`;
    case "newline":
      return "<br>";
    case "span":
      return `<span${id}${attr("class", a.class)}>${kids()}</span>`;
    case "iframe":
      // An embedded video or interactive: linked rather than embedded.
      return a.src
        ? `<p class="embed"><a href="${esc(a.src)}" target="_blank" rel="noopener">Open the linked media in a new tab ↗</a></p>`
        : "";
    case "code": {
      // Code that is marked as a block, or runs over several lines, keeps its line
      // breaks and indentation; anything else is a word or two inside a sentence.
      const inner = kids();
      if (a.display !== "block" && !inner.trim().includes("\n")) return `<code${id}>${inner}</code>`;
      const numbered = String(a.class ?? "").includes("line-numbering") ? ' class="numbered"' : "";
      return `<pre${id}${numbered}><code>${dedent(inner)}</code></pre>`;
    }
    case "cite":
    case "cite-title":
      return `<cite>${kids()}</cite>`;
    case "div":
      return `<div${id}${attr("class", a.class)}>${kids()}</div>`;
    case "foreign":
      return `<i class="foreign">${kids()}</i>`;
    case "space": {
      // A run of blank space; underlined, it is a blank for the reader to fill in.
      const blank = "&nbsp;".repeat(Math.min(Number(a.count) || 1, 60));
      return a.effect === "underline" ? `<span class="blank">${blank}</span>` : blank;
    }
    case "sup":
    case "sub":
      return `<${tag}>${kids()}</${tag}>`;
    case "table":
      return `<figure${id} class="table">${kids()}</figure>`;
    case "thead":
      return `<thead>${kids({ inHead: true })}</thead>`;
    case "tbody":
      return `<tbody>${kids({ inHead: false })}</tbody>`;
    case "tfoot":
      return `<tfoot>${kids({ inHead: false })}</tfoot>`;
    case "row":
      return `<tr>${kids()}</tr>`;
    case "entry": {
      const el = ctx.inHead ? "th" : "td";
      const from = ctx.cols.indexOf(a.namest);
      const to = ctx.cols.indexOf(a.nameend);
      const colspan = a.namest && from >= 0 && to > from ? to - from + 1 : 0;
      const rowspan = Number(a.morerows) > 0 ? Number(a.morerows) + 1 : 0;
      return `<${el}${attr("colspan", colspan)}${attr("rowspan", rowspan)}>${kids()}</${el}>`;
    }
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
    const body = blocks(children.filter((k) => k !== title), inner);
    if (title) {
      // A heading with nothing under it (every question was in the exercise bank) is dropped.
      if (body.length === 0) continue;
      const text = render(title.title, { ...inner, parent: "title" });
      out.push(`<h${level}${attr("id", a.id)}${attr("class", a.class)}>${text}</h${level}>`);
    } else if (a.id) {
      out.push(`<div${attr("id", a.id)}></div>`);
    }
    out.push(...body);
  }
  return out;
}

// A formula counts as one word, however many symbols it is built from.
const wordCount = (html: string) =>
  html
    .replace(/<math[\s\S]*?<\/math>/g, " x ")
    .replace(/<[^>]*>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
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
  const lessons = await prisma.lesson.findMany({
    where: { module: { course: { slug: BOOK } } },
  });
  const base: Ctx = {
    parent: "content",
    level: 1,
    inHead: false,
    alt: "",
    cols: [],
    aligns: [],
    align: "",
    worked: false,
    flat: false,
  };
  let pageTotal = 0;
  let bankedTotal = 0;
  for (const lesson of lessons) {
    const moduleId = lesson.sourceUrl.split("/")[1];
    lessonByModule.set(moduleId, { id: lesson.id, title: lesson.title });
  }
  const converted: { id: number; pages: string[] }[] = [];
  const landed = new Map<string, number>(); // "m12345#id" -> the page of that lesson it is on
  let multi = 0;
  let longest = { title: "", pages: 0 };

  for (const lesson of lessons) {
    const xml = readFileSync(path.join(BOOK_DIR, lesson.sourceUrl), "utf8");
    const parsed: Node[] = parser.parse(xml);
    const doc: Node[] = parsed.find((n) => "document" in n)?.document ?? [];
    const content: Node[] = doc.find((n) => "content" in n)?.content ?? [];
    const glossaries = doc.filter((n) => "glossary" in n);
    targets = collectTargets(content);

    banked = 0;
    const list = [...blocks(content, base), ...glossaries.map((g) => renderNode(g, base))];
    if (banked > 0) {
      bankedTotal += banked;
      list.push(
        `<p class="bank-note">${banked} practice ${banked === 1 ? "question" : "questions"} for this section ` +
          `${banked === 1 ? "is" : "are"} held in OpenStax's online exercise bank and ${banked === 1 ? "is" : "are"} ` +
          `not part of the book's source files. Open this section on openstax.org to answer them.</p>`
      );
    }
    const pages = linkAcrossPages(paginate(list));
    const moduleId = lesson.sourceUrl.split("/")[1];
    pages.forEach((html, i) => {
      for (const m of html.matchAll(/\sid="([^"]+)"/g)) landed.set(`${moduleId}#${m[1]}`, i + 1);
    });
    converted.push({ id: lesson.id, pages });
    pageTotal += pages.length;
    if (pages.length > 1) multi++;
    if (pages.length > longest.pages) longest = { title: lesson.title, pages: pages.length };
  }

  // Second pass: point links between lessons at the right lesson and page, then save.
  let crossLinks = 0;
  for (const { id, pages } of converted) {
    const content = pages
      .join(`\n${PAGE_BREAK}\n`)
      .replace(/href="xref:(m\d+)(?:#([^"]+))?"/g, (_, moduleId: string, target?: string) => {
        crossLinks++;
        const dest = lessonByModule.get(moduleId)!;
        const page = target ? landed.get(`${moduleId}#${target}`) : undefined;
        return `href="/lessons/${dest.id}${page && page > 1 ? `?page=${page}` : ""}${target ? `#${target}` : ""}"`;
      });
    await prisma.lesson.update({ where: { id }, data: { content, searchText: htmlToText(content) } });
  }

  console.log(`${BOOK}: converted ${lessons.length} lessons into ${pageTotal} pages`);
  if (crossLinks > 0) console.log(`${crossLinks} links between lessons resolved`);
  console.log(`${multi} lessons span more than one page; longest: "${longest.title}" (${longest.pages} pages)`);
  if (bankedTotal > 0) console.log(`${bankedTotal} questions held in the OpenStax exercise bank were left out`);
  if (unknown.size === 0) console.log("No unknown tags");
  else console.log("Unknown tags:", Object.fromEntries(unknown));
}

main().finally(() => prisma.$disconnect());
