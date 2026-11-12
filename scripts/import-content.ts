import { readFileSync } from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/db";

const BOOK_DIR = "/data/openstax-lms/content/osbooks-astronomy";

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

function render(nodes: Node[], ctx: Ctx): string {
  return nodes.map((n) => renderNode(n, ctx)).join("");
}

function renderNode(node: Node, ctx: Ctx): string {
  if ("#text" in node) return esc(String(node["#text"]));

  const tag = Object.keys(node).find((k) => k !== ":@")!;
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

async function main() {
  const lessons = await prisma.lesson.findMany();
  for (const lesson of lessons) {
    const xml = readFileSync(path.join(BOOK_DIR, lesson.sourceUrl), "utf8");
    const html = render(parser.parse(xml), { parent: "", level: 1, inHead: false, alt: "" });
    await prisma.lesson.update({ where: { id: lesson.id }, data: { content: html.trim() } });
  }
  console.log(`Converted ${lessons.length} lessons`);
  if (unknown.size === 0) console.log("No unknown tags");
  else console.log("Unknown tags:", Object.fromEntries(unknown));
}

main().finally(() => prisma.$disconnect());
