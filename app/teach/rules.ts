// The rules an exam must meet, shared by the Exam Builder's pages and actions.
export const MIN_QUESTIONS = 3; // fewest questions an exam can be submitted with
export const MIN_CHOICES = 3;
export const MAX_CHOICES = 6;

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In review",
  VERIFIED: "Verified",
  PUBLISHED: "Published",
  RETIRED: "Retired",
};

type Q = { prompt: string; sourceLessonId: number | null; choices: { text: string; isCorrect: boolean }[] };

// What is wrong with one question, in words for its author. Empty when it is sound.
export function questionProblems(q: Q): string[] {
  const problems: string[] = [];
  if (!q.prompt.trim()) problems.push("the question text is empty");
  if (q.sourceLessonId === null) problems.push("it is not linked to a lesson");
  if (q.choices.length < MIN_CHOICES || q.choices.length > MAX_CHOICES)
    problems.push(`it needs ${MIN_CHOICES} to ${MAX_CHOICES} choices`);
  if (q.choices.filter((c) => c.isCorrect).length !== 1) problems.push("exactly one choice must be marked correct");
  if (new Set(q.choices.map((c) => c.text.trim().toLowerCase())).size < q.choices.length)
    problems.push("two choices are the same");
  return problems;
}
