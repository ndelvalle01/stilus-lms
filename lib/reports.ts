import { prisma } from "./db";
import { examScope } from "./org";
import { examHours, readingHours } from "./cpm";
import { weightedScore } from "./scoring";

// Reports for teachers and the Admin: how each student is doing in a course.
// Everything here is worked out from what the platform already records.

export const INACTIVE_DAYS = 14; // a student with no activity for this long is flagged

export type RosterRow = {
  learnerId: number;
  name: string;
  email: string;
  lessonsDone: number;
  chaptersRead: number;
  practiceDone: number; // practice sets completed at least once
  practiceBest: number | null; // average of the best score on each completed set
  examsTaken: number;
  examsPassed: number; // best score at or above the course's pass mark
  weighted: number | null; // average of the recency-weighted score on each exam taken
  hoursRemaining: number; // study hours left on the roadmap
  lastActive: Date | null;
  flags: string[]; // reasons this student may need attention
};

export type ExamResult = {
  examId: number;
  title: string;
  chapter: number;
  attempts: { date: Date; score: number }[];
  best: number | null;
  weighted: number | null;
  passed: boolean;
};

export type CourseReport = {
  totals: { lessons: number; chapters: number; practice: number; exams: number; hours: number };
  chapters: { position: number; title: string; hours: number }[]; // study hours for each chapter, reading plus exams
  rows: RosterRow[];
  exams: Map<number, ExamResult[]>; // by learner id, every exam of the course in chapter order
};

type CourseRef = { id: number; passMark: number };

// The roster for one course. Pass learnerIds to report on just those students,
// and until to count only exam attempts handed in by that moment.
export async function courseReport(course: CourseRef, learnerIds?: number[], until?: Date): Promise<CourseReport> {
  const [modules, lengths, enrolled] = await Promise.all([
    prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { position: "asc" },
      select: {
        id: true,
        position: true,
        title: true,
        lessons: { select: { id: true } },
        assessments: {
          where: { ...(await examScope()), kind: "EXAM", status: "PUBLISHED" },
          orderBy: { id: "asc" },
          select: { id: true, title: true, timeLimitMinutes: true, _count: { select: { questions: true } } },
        },
      },
    }),
    prisma.$queryRaw<{ moduleId: number; chars: number }[]>`
      SELECT l."moduleId" AS "moduleId", COALESCE(SUM(LENGTH(l."searchText")), 0)::int AS chars
      FROM "Lesson" l JOIN "Module" m ON m.id = l."moduleId"
      WHERE m."courseId" = ${course.id}
      GROUP BY l."moduleId"`,
    prisma.enrollment.findMany({
      where: {
        courseId: course.id,
        learner: { role: "LEARNER" },
        ...(learnerIds ? { learnerId: { in: learnerIds } } : {}),
      },
      select: { learner: { select: { id: true, name: true, email: true } } },
    }),
  ]);

  const students = enrolled.map((e) => e.learner).sort((a, b) => a.name.localeCompare(b.name));
  const ids = students.map((s) => s.id);
  const lessonIds = modules.flatMap((m) => m.lessons.map((l) => l.id));
  const examIds = modules.flatMap((m) => m.assessments.map((e) => e.id));
  const practiceSets = await prisma.assessment.findMany({
    where: { kind: "EXERCISE", status: "PUBLISHED", lessonId: { in: lessonIds } },
    select: { id: true },
  });
  const practiceIds = practiceSets.map((p) => p.id);

  const [progress, attempts, practice, visits] = await Promise.all([
    prisma.lessonProgress.findMany({
      where: { learnerId: { in: ids }, lessonId: { in: lessonIds } },
      select: { learnerId: true, lessonId: true, completedAt: true },
    }),
    prisma.attempt.findMany({
      where: {
        learnerId: { in: ids },
        assessmentId: { in: examIds },
        submittedAt: until ? { not: null, lte: until } : { not: null },
      },
      orderBy: { submittedAt: "asc" },
      select: { learnerId: true, assessmentId: true, score: true, submittedAt: true },
    }),
    prisma.exerciseResult.findMany({
      where: { learnerId: { in: ids }, assessmentId: { in: practiceIds } },
      select: { learnerId: true, bestScore: true, updatedAt: true },
    }),
    prisma.lessonVisit.findMany({
      where: { learnerId: { in: ids }, lessonId: { in: lessonIds } },
      select: { learnerId: true, updatedAt: true },
    }),
  ]);

  // Study hours for each chapter's reading and exams, as on the roadmap.
  const chars = new Map<number, number>(lengths.map((r): [number, number] => [r.moduleId, Number(r.chars)]));
  const chapters = modules.map((m) => ({
    position: m.position,
    title: m.title,
    lessonIds: m.lessons.map((l) => l.id),
    readHours: readingHours(chars.get(m.id) ?? 0, m.lessons.length),
    exams: m.assessments.map((e) => ({
      id: e.id,
      title: e.title,
      hours: examHours(e.timeLimitMinutes, e._count.questions),
    })),
  }));
  const totalHours = chapters.reduce((h, c) => h + c.readHours + c.exams.reduce((x, e) => x + e.hours, 0), 0);

  const now = Date.now();
  const exams = new Map<number, ExamResult[]>();
  const rows = students.map((s): RosterRow => {
    const read = new Set(progress.filter((p) => p.learnerId === s.id).map((p) => p.lessonId));
    const mine = attempts.filter((a) => a.learnerId === s.id);
    const sets = practice.filter((p) => p.learnerId === s.id);

    const results: ExamResult[] = chapters.flatMap((c) =>
      c.exams.map((e) => {
        const tries = mine.filter((a) => a.assessmentId === e.id);
        const scores = tries.map((a) => a.score ?? 0);
        const best = scores.length > 0 ? Math.max(...scores) : null;
        return {
          examId: e.id,
          title: e.title,
          chapter: c.position,
          attempts: tries.map((a) => ({ date: a.submittedAt ?? new Date(0), score: a.score ?? 0 })),
          best,
          weighted: weightedScore(scores),
          passed: best !== null && best >= course.passMark,
        };
      })
    );
    exams.set(s.id, results);
    const passedIds = new Set(results.filter((r) => r.passed).map((r) => r.examId));
    const taken = results.filter((r) => r.best !== null);

    let hoursRemaining = 0;
    let chaptersRead = 0;
    let waiting = 0; // exams not yet passed on chapters the student has finished reading
    for (const c of chapters) {
      const done = c.lessonIds.filter((id) => read.has(id)).length;
      const finished = c.lessonIds.length > 0 && done === c.lessonIds.length;
      if (finished) chaptersRead++;
      hoursRemaining += c.lessonIds.length > 0 ? c.readHours * (1 - done / c.lessonIds.length) : 0;
      for (const e of c.exams) {
        if (passedIds.has(e.id)) continue;
        hoursRemaining += e.hours;
        if (finished) waiting++;
      }
    }

    const stamps = [
      ...progress.filter((p) => p.learnerId === s.id).map((p) => p.completedAt),
      ...mine.map((a) => a.submittedAt),
      ...sets.map((p) => p.updatedAt),
      ...visits.filter((v) => v.learnerId === s.id).map((v) => v.updatedAt),
    ].filter((d): d is Date => d instanceof Date);
    const lastActive = stamps.length > 0 ? new Date(Math.max(...stamps.map((d) => d.getTime()))) : null;
    const idleDays = lastActive ? Math.floor((now - lastActive.getTime()) / 86_400_000) : null;

    const complete = chaptersRead === chapters.length && passedIds.size === examIds.length && chapters.length > 0;
    const flags: string[] = [];
    if (idleDays === null) flags.push("Not started");
    else if (idleDays >= INACTIVE_DAYS && !complete) flags.push(`Inactive ${idleDays} days`);
    if (waiting > 0) flags.push(`${waiting} ${waiting === 1 ? "exam" : "exams"} waiting`);

    const weights = taken.map((r) => r.weighted).filter((w): w is number => w !== null);
    return {
      learnerId: s.id,
      name: s.name,
      email: s.email,
      lessonsDone: read.size,
      chaptersRead,
      practiceDone: sets.length,
      practiceBest: sets.length > 0 ? sets.reduce((n, p) => n + p.bestScore, 0) / sets.length : null,
      examsTaken: taken.length,
      examsPassed: passedIds.size,
      weighted: weights.length > 0 ? weights.reduce((a, b) => a + b, 0) / weights.length : null,
      hoursRemaining: Math.max(0, Math.round(hoursRemaining * 10) / 10),
      lastActive,
      flags,
    };
  });

  return {
    totals: {
      lessons: lessonIds.length,
      chapters: chapters.length,
      practice: practiceIds.length,
      exams: examIds.length,
      hours: Math.round(totalHours * 10) / 10,
    },
    chapters: chapters.map((c) => ({
      position: c.position,
      title: c.title,
      hours: c.readHours + c.exams.reduce((x, e) => x + e.hours, 0),
    })),
    rows,
    exams,
  };
}

export type QuestionStat = {
  id: number;
  position: number;
  prompt: string;
  answered: number;
  correct: number;
  choices: { id: number; text: string; isCorrect: boolean; picked: number }[];
  concern: string | null; // why this question deserves a second look
};

const MIN_ANSWERS = 5; // too few answers say nothing about a question
const LOW_CORRECT = 0.3;

// How students answered each question of one exam. Only students' submitted attempts count.
// Pass learnerIds to look at just those students, such as one classroom.
export async function examAnalysis(examId: number, passMark: number, learnerIds?: number[]) {
  const who = { role: "LEARNER" as const, ...(learnerIds ? { id: { in: learnerIds } } : {}) };
  const [questions, attempts, responses] = await Promise.all([
    prisma.question.findMany({
      where: { assessmentId: examId },
      orderBy: { position: "asc" },
      select: {
        id: true,
        position: true,
        prompt: true,
        choices: { orderBy: { position: "asc" }, select: { id: true, text: true, isCorrect: true } },
      },
    }),
    prisma.attempt.findMany({
      where: { assessmentId: examId, submittedAt: { not: null }, learner: who },
      select: { learnerId: true, score: true },
    }),
    prisma.response.findMany({
      where: { attempt: { assessmentId: examId, submittedAt: { not: null }, learner: who } },
      select: { questionId: true, choiceId: true },
    }),
  ]);

  const picks = new Map<number, number>(); // choice id -> times picked
  for (const r of responses) picks.set(r.choiceId, (picks.get(r.choiceId) ?? 0) + 1);

  const stats: QuestionStat[] = questions.map((q) => {
    const choices = q.choices.map((c) => ({ ...c, picked: picks.get(c.id) ?? 0 }));
    const answered = choices.reduce((n, c) => n + c.picked, 0);
    const right = choices.find((c) => c.isCorrect);
    const correct = right?.picked ?? 0;
    const favourite = choices.reduce((a, b) => (b.picked > a.picked ? b : a), choices[0]);
    let concern: string | null = null;
    if (answered >= MIN_ANSWERS) {
      if (favourite && right && favourite.id !== right.id && favourite.picked > right.picked)
        concern = "Most students chose a different answer from the one marked correct. Check the answer key.";
      else if (correct / answered < LOW_CORRECT) concern = "Fewer than 30% answered correctly. Check the wording and the key.";
    }
    return { id: q.id, position: q.position, prompt: q.prompt, answered, correct, choices, concern };
  });

  const scores = attempts.map((a) => a.score ?? 0);
  return {
    stats,
    attempts: attempts.length,
    students: new Set(attempts.map((a) => a.learnerId)).size,
    average: scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    passRate: scores.length > 0 ? scores.filter((s) => s >= passMark).length / scores.length : null,
  };
}
