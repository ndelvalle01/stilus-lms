// Where a course's text comes from, and how to credit it. Most courses are
// OpenStax textbooks under a Creative Commons license; a course may instead be
// built from another text, such as the King James Bible, which is in the public domain.

export type Source = { title: string; sourceBook: string; license: string; attributionUrl: string; publisher: string };

export const OPENSTAX = "OpenStax";
export const fromOpenStax = (c: { publisher: string }) => c.publisher === OPENSTAX;

// The credit line under a lesson or course: "Adapted from X by OpenStax, licensed under Y."
export function creditLine(c: Omit<Source, "title">, verb = "Adapted from") {
  return fromOpenStax(c)
    ? `${verb} ${c.sourceBook} by OpenStax, licensed under ${c.license}.`
    : `Text of ${c.sourceBook}. ${c.license}.`;
}

// The required-materials sentence of a syllabus, before any link.
export function materialsLine(c: Source) {
  return fromOpenStax(c)
    ? { work: c.title, rest: `, by OpenStax. Licensed under ${c.license}. Free to read on this site` }
    : { work: c.sourceBook, rest: `. ${c.license}. The text of ${c.title.replace(/\s*\(KJV\)$/, "")} is free to read on this site` };
}
