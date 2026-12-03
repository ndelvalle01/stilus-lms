import { isKjv } from "./kjv";

// What a course calls its main divisions. A textbook has chapters. A book of
// the Bible already has chapters of its own, so its divisions are study units,
// each holding a few of them.
export type PartWords = { One: string; one: string; Many: string; many: string };
const CHAPTER: PartWords = { One: "Chapter", one: "chapter", Many: "Chapters", many: "chapters" };
const UNIT: PartWords = { One: "Unit", one: "unit", Many: "Units", many: "units" };
export const partWords = (slug: string): PartWords => (isKjv(slug) ? UNIT : CHAPTER);
