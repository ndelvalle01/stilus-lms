// The Chapter Review page gathers, for every lesson of a chapter, the parts of
// the book meant for looking back: the section summary or key concepts, the key
// equations, and the key terms. They are cut out of the lesson text the importer
// already stored, so no book needs importing again.

// Highlights made on a review are kept with the lesson they came from, under
// this page number. Real lesson pages start at 1.
export const REVIEW_PAGE = 0;

// The classes OpenStax gives the headings of those parts, in the order shown.
const PARTS = [
  { classes: ["summary", "section-summary", "key-concepts"], label: "Summary" },
  { classes: ["key-equations"], label: "Key equations" },
] as const;

export type ReviewPart = { label: string; html: string };

// The text under a heading: everything up to the next heading of the same or a
// higher level, or the glossary that ends a lesson. Some books follow the key
// equations with an untitled block of exercises, which the importer leaves as
// an empty <div> marker and the exercises themselves; the part stops there too.
export function under(content: string, from: number, level: number) {
  const rest = content.slice(from);
  const stop = rest.search(
    new RegExp(`<h[1-${level}][\\s>]|<section class="glossary">|<div[^>]*>\\s*</div>|<div[^>]*\\bclass="[^"]*\\bexercise\\b`),
  );
  return (stop < 0 ? rest : rest.slice(0, stop))
    .replace(/<!--page-->/g, "")
    .replace(/<p[^>]*>\s*For the following (?:exercises|problems)[\s\S]*$/, "")
    .trim();
}

// A nested <section class="…"> … </section>, closing tag matched by counting.
function sectionBody(content: string, from: number) {
  let depth = 1;
  const tags = /<\/?section\b[^>]*>/g;
  tags.lastIndex = from;
  for (let m = tags.exec(content); m; m = tags.exec(content)) {
    depth += m[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return content.slice(from, m.index).trim();
  }
  return content.slice(from).trim();
}

// The review parts found in one lesson's text, in a fixed order. Empty when the book marks none.
export function reviewParts(content: string): ReviewPart[] {
  const found: ReviewPart[] = [];
  for (const part of PARTS) {
    const names = part.classes.join("|");
    const pieces: string[] = [];
    const heading = new RegExp(`<h([1-6])[^>]*\\bclass="(?:${names})"[^>]*>[\\s\\S]*?</h\\1>`, "g");
    for (const m of content.matchAll(heading)) pieces.push(under(content, m.index + m[0].length, Number(m[1])));
    const section = new RegExp(`<section[^>]*\\bclass="(?:${names})"[^>]*>`, "g");
    for (const m of content.matchAll(section)) pieces.push(sectionBody(content, m.index + m[0].length));
    const html = pieces.filter(Boolean).join("\n");
    if (html) found.push({ label: part.label, html });
  }
  return found;
}

export const reviewHref = (slug: string, chapter: number) => `/courses/${slug}/review/${chapter}`;
