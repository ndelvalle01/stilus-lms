// Lesson.content holds every page of a lesson, separated by this marker.
export const PAGE_BREAK = "<!--page-->";

export function splitPages(content: string): string[] {
  return content.split(PAGE_BREAK);
}
