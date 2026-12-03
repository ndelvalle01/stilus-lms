import { fromOpenStax } from "./source";
// A lesson's reference page shows two kinds of reference: the ones the book
// itself carries, cut out of the lesson text the importer already stored, and
// the ones teachers add (the LessonReference table).

import { under } from "./review";

export const referencesHref = (lessonId: number) => `/lessons/${lessonId}/references`;

// ---------- teacher-added references ----------

export const KINDS = ["BOOK", "ARTICLE", "WEBSITE", "VIDEO", "OTHER"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = {
  BOOK: "Book",
  ARTICLE: "Article",
  WEBSITE: "Website",
  VIDEO: "Video",
  OTHER: "Other",
};
export const asKind = (value: unknown): Kind => (KINDS.includes(value as Kind) ? (value as Kind) : "OTHER");

export const MAX_TITLE = 300;
export const MAX_AUTHOR = 200;
export const MAX_DETAILS = 300;
export const MAX_URL = 2000;
export const MAX_NOTE = 1000;

// A web address is kept only when it is an ordinary http or https link, so a
// reference can never carry a script. Returns "" for an empty box and null for
// anything else that is not a web address.
export function cleanUrl(raw: string): string | null {
  const text = raw.trim();
  if (text === "") return "";
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// ---------- references the book provides ----------

export type BookLink = { href: string; label: string };
export type BookReferences = {
  cited: string[]; // each source the lesson's text cites, as HTML
  further: string; // the book's own reading list for the lesson, as HTML; "" when it has none
  links: BookLink[]; // outside web links in the lesson's text
};

const plain = (html: string) =>
  html
    .replace(/<math[\s\S]*?<\/math>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const OUTSIDE = /<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;

// A bare web address inside a citation becomes a link that opens in a new tab.
const linkify = (html: string) =>
  html.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');

export function bookReferences(content: string): BookReferences {
  // Sources cited in the text. The importer keeps each one as
  // <cite><aside data-kind="reference">…</aside></cite> where it is cited.
  const cited: string[] = [];
  const seen = new Set<string>();
  for (const m of content.matchAll(/<cite>\s*<aside\b[^>]*data-kind="reference"[^>]*>([\s\S]*?)<\/aside>\s*<\/cite>/g)) {
    const html = m[1].trim();
    const key = plain(html).toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      cited.push(/<a\b/.test(html) ? html : linkify(html));
    }
  }

  // The book's own reading list, where it has one ("For Further Exploration").
  const pieces: string[] = [];
  const heading = /<h([1-6])[^>]*\bclass="(?:further-exploration|further-reading|references|suggested-reading)"[^>]*>[\s\S]*?<\/h\1>/g;
  const spans: [number, number][] = [];
  for (const m of content.matchAll(heading)) {
    const from = m.index + m[0].length;
    const body = under(content, from, Number(m[1]));
    if (body) {
      pieces.push(body);
      spans.push([m.index, from + body.length + 1]);
    }
  }
  const further = pieces.join("\n");

  // Outside links in the rest of the text: not those already shown above.
  const links: BookLink[] = [];
  const hrefs = new Set<string>();
  const inFurther = (at: number) => spans.some(([a, b]) => at >= a && at <= b);
  const text = content.replace(/<cite>[\s\S]*?<\/cite>/g, (c) => " ".repeat(c.length));
  for (const m of text.matchAll(OUTSIDE)) {
    const href = m[1];
    if (inFurther(m.index) || hrefs.has(href)) continue;
    hrefs.add(href);
    const label = plain(m[2]);
    links.push({ href, label: label && label !== href ? label : "" });
  }
  return { cited, further, links };
}

// How to cite the lesson itself.
export function lessonCitation(lesson: { title: string; sourceUrl: string }, chapter: { position: number; title: string }, course: { title: string; license: string; attributionUrl: string; sourceBook: string; publisher: string }) {
  return {
    text: fromOpenStax(course)
      ? `OpenStax. “${lesson.title}.” Chapter ${chapter.position}, “${chapter.title},” in ${course.title}. Houston, TX: OpenStax.`
      : `${course.sourceBook}. ${lesson.title}.`,
    // The importer stores where a lesson came from inside the book's files, which
    // is not always a web address; the book's own page is the fallback.
    url: /^https?:\/\//.test(lesson.sourceUrl) ? lesson.sourceUrl : course.attributionUrl,
    license: course.license,
  };
}
