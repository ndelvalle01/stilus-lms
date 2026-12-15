// Rubrics: an assignment may have its own rubric, a list of criteria, each
// with scoring levels worth some points. A teacher grading by rubric picks one
// level for every criterion; the work's grade is the points earned as a
// percent of the most points the rubric allows. That percent is stored on the
// work like any other grade, so the gradebook needs to know nothing about
// rubrics.
//
// Once any student's work has been graded with the rubric, its criteria and
// points can no longer change, so every grade given with it stays true.

import { prisma } from "@/lib/db";

export const MAX_CRITERIA = 20;
export const MAX_LEVELS = 6;
export const LEVEL_ROWS = 5; // empty level rows offered on a criterion form
export const MAX_CRITERION_TITLE = 160;
export const MAX_DESCRIPTION = 1000;
export const MAX_LEVEL_LABEL = 80;
export const MAX_POINTS = 1000;
export const MAX_COMMENT = 1000;

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

export type LevelInput = { label: string; description: string; points: number };
export type CriterionInput = { title: string; description: string; levels: LevelInput[] };

// The criterion typed into a rubric form: a title, a description and the level
// rows named level-<n>-label, level-<n>-points and level-<n>-description.
// Rows left empty are skipped. Returns a message when something is wrong.
export function parseCriterion(formData: FormData): CriterionInput | string {
  const title = text(formData.get("title"), MAX_CRITERION_TITLE);
  if (!title) return "Give the criterion a name, such as “Accuracy”.";
  const description = text(formData.get("description"), MAX_DESCRIPTION);
  const levels: LevelInput[] = [];
  for (let n = 0; n < MAX_LEVELS + LEVEL_ROWS; n++) {
    const label = text(formData.get(`level-${n}-label`), MAX_LEVEL_LABEL);
    const rawPoints = String(formData.get(`level-${n}-points`) ?? "").trim();
    const levelDescription = text(formData.get(`level-${n}-description`), MAX_DESCRIPTION);
    if (!label && !rawPoints && !levelDescription) continue;
    if (!label) return `Give level ${levels.length + 1} a name, such as “Excellent”.`;
    const points = Number(rawPoints);
    if (rawPoints === "" || !Number.isFinite(points) || points < 0 || points > MAX_POINTS)
      return `The points for “${label}” must be a number from 0 to ${MAX_POINTS}.`;
    levels.push({ label, description: levelDescription, points: Math.round(points * 100) / 100 });
  }
  if (levels.length < 2) return "A criterion needs at least two levels to choose between.";
  if (levels.length > MAX_LEVELS) return `A criterion can have at most ${MAX_LEVELS} levels.`;
  if (Math.max(...levels.map((l) => l.points)) <= 0) return "At least one level must be worth more than 0 points.";
  if (new Set(levels.map((l) => l.label.toLowerCase())).size !== levels.length) return "Each level needs a different name.";
  return { title, description, levels };
}

type Scorable = { levels: { id: number; points: number }[] };

// The most points a rubric allows: the best level of every criterion.
export const maxPoints = (criteria: Scorable[]) =>
  criteria.reduce((sum, c) => sum + Math.max(0, ...c.levels.map((l) => l.points)), 0);

// The grade, a percent rounded to one decimal, for the levels picked: one per
// criterion, given as criterion id → level id. Null when a criterion has no
// level picked, or the level is not one of its own.
export function rubricPercent(criteria: (Scorable & { id: number })[], picked: Map<number, number>): number | null {
  const most = maxPoints(criteria);
  if (criteria.length === 0 || most <= 0) return null;
  let earned = 0;
  for (const c of criteria) {
    const level = c.levels.find((l) => l.id === picked.get(c.id));
    if (!level) return null;
    earned += level.points;
  }
  return Math.round((earned / most) * 1000) / 10;
}

// A number of points as shown on pages: "4", "2.5".
export const pointsText = (points: number) => String(Math.round(points * 100) / 100);

// Whether any student's work has been graded with this assignment's rubric,
// which fixes its criteria and points.
export async function rubricLocked(assignmentId: number) {
  const used = await prisma.rubricScore.findFirst({
    where: { work: { assignmentId, score: { not: null } } },
    select: { id: true },
  });
  return used !== null;
}
