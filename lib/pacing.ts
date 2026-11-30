import type { RosterRow } from "./reports";

// Pacing for a classroom. The course's study hours (the same estimates as the
// roadmap) are spread evenly over the classroom's dates, which gives each
// chapter a date to be finished by and says how far along a student should be
// on any day. A student is behind when their own progress trails that by more
// than the tolerance.

const DAY_MS = 86_400_000;
export const PACE_TOLERANCE = 0.1; // a tenth of the course behind schedule before it is flagged

const dayOnly = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const daysBetween = (from: Date, to: Date) => Math.round((dayOnly(to) - dayOnly(from)) / DAY_MS);

// How much of the classroom's time has gone by, from 0 before it starts to 1 on its last day.
export function expectedFraction(start: Date, end: Date, today = new Date()) {
  const total = daysBetween(start, end) + 1;
  const elapsed = daysBetween(start, today) + 1;
  return Math.min(1, Math.max(0, elapsed / total));
}

export type ChapterDue = { position: number; title: string; hours: number; due: Date };

// The date each chapter should be finished by, in proportion to its study hours.
export function chapterSchedule(chapters: { position: number; title: string; hours: number }[], start: Date, end: Date) {
  const days = daysBetween(start, end) + 1;
  const total = chapters.reduce((h, c) => h + c.hours, 0);
  let sofar = 0;
  return chapters.map((c): ChapterDue => {
    sofar += c.hours;
    const day = total > 0 ? Math.max(1, Math.ceil((sofar / total) * days - 1e-9)) : days;
    return { ...c, due: new Date(dayOnly(start) + (day - 1) * DAY_MS) };
  });
}

// The chapter the class should be working on today: the first one not yet due.
export function targetChapter(schedule: ChapterDue[], today = new Date()) {
  return schedule.find((c) => dayOnly(c.due) >= dayOnly(today)) ?? schedule[schedule.length - 1] ?? null;
}

// The share of the course's study hours a student has behind them, from 0 to 1.
export function progressFraction(row: RosterRow | null, totalHours: number) {
  if (!row || totalHours <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - row.hoursRemaining / totalHours));
}

export type Pace = { progress: number; expected: number; behind: boolean; started: boolean };

export function paceOf(row: RosterRow | null, totalHours: number, start: Date, end: Date, today = new Date()): Pace {
  const expected = expectedFraction(start, end, today);
  const progress = progressFraction(row, totalHours);
  const started = dayOnly(today) >= dayOnly(start);
  return { progress, expected, started, behind: started && progress < expected - PACE_TOLERANCE };
}

// Why a student may need the teacher's attention. Nothing is flagged before the classroom starts.
export function riskFlags(row: RosterRow | null, pace: Pace, grade: number | null, passMark: number) {
  if (!pace.started) return [];
  const flags: string[] = [];
  if (pace.behind) flags.push("Behind schedule");
  if (grade !== null && grade < passMark) flags.push("Below pass mark");
  for (const f of row?.flags ?? ["Not started"]) flags.push(f);
  return flags;
}
