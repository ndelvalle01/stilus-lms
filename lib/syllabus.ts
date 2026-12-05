import { fromOpenStax } from "./source";
import { prisma } from "./db";
import { courseReport } from "./reports";
import { chapterSchedule } from "./pacing";
import { dayText, durationLabel } from "./classrooms";

// The syllabus of a classroom, laid out the way university syllabus templates
// are: course and instructor, description, learning outcomes, materials, graded
// work and weights, grading scale, a week-by-week schedule, course policies and
// the university's statements. The teacher writes the prose; everything with a
// date or a number in it comes from the classroom, so it cannot fall out of step.

export const MAX_SHORT = 300;
export const MAX_LONG = 6000;
export const MAX_STATEMENTS = 12000;

const DAY_MS = 86_400_000;

export const CHANGE_NOTICE =
  "This syllabus is a guide to the course. The instructor may adjust the schedule, assignments and due dates as the class goes on, and will tell the class when that happens. Dates and weights shown here always reflect the classroom as it stands today.";

// What the form starts from before a teacher has written anything.
export const DEFAULT_SCALE = (passMark: number) =>
  `A  90–100%\nB  80–89%\nC  70–79%\nD  60–69%\nF  below 60%\n\nAn exam counts as passed at ${passMark}% or higher.`;

export type GradedItem = { kind: "Exam" | "Assignment"; title: string; chapter: number; weight: number; share: number; due: Date | null };
export type Week = {
  number: number;
  from: Date;
  to: Date;
  chapters: { position: number; title: string }[];
  exams: string[];
  assignments: { title: string; due: Date }[];
};

export type SyllabusText = {
  description: string;
  outcomes: string;
  contact: string;
  officeHours: string;
  materials: string;
  gradingScale: string;
  policies: string;
};

// Everything a syllabus shows, for the classroom with this id. Null when there is no such classroom.
export async function syllabusData(classroomId: number) {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      startDate: true,
      endDate: true,
      teacherId: true,
      teacher: { select: { name: true, email: true } },
      syllabus: true,
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          sourceBook: true,
          publisher: true,
          license: true,
          attributionUrl: true,
          passMark: true,
        },
      },
      assignments: {
        orderBy: [{ dueAt: "asc" }, { id: "asc" }],
        select: { id: true, title: true, dueAt: true, weight: true, lesson: { select: { module: { select: { position: true } } } } },
      },
      examWeights: { select: { assessmentId: true, weight: true } },
    },
  });
  if (!classroom) return null;
  // The department this organization files the course under, with its college and university.
  const filed = await prisma.departmentCourse.findFirst({
    where: { courseId: classroom.course.id },
    select: { department: { select: { name: true, college: { select: { name: true, university: { select: { name: true, syllabusStatements: true } } } } } } },
  });
  const course = { ...classroom.course, department: filed?.department ?? null };
  const [report, exams] = await Promise.all([
    courseReport(course, []),
    prisma.assessment.findMany({
      where: { kind: "EXAM", status: "PUBLISHED", module: { courseId: course.id } },
      orderBy: [{ module: { position: "asc" } }, { id: "asc" }],
      select: { id: true, title: true, module: { select: { position: true } } },
    }),
  ]);
  const schedule = chapterSchedule(report.chapters, classroom.startDate, classroom.endDate);
  const dueOf = new Map(schedule.map((c) => [c.position, c.due]));

  // Graded work, with each item's share of the final grade.
  const weightOf = new Map(classroom.examWeights.map((w) => [w.assessmentId, w.weight]));
  const items: Omit<GradedItem, "share">[] = [
    ...exams.map((e) => ({ kind: "Exam" as const, title: e.title, chapter: e.module.position, weight: weightOf.get(e.id) ?? 1, due: dueOf.get(e.module.position) ?? null })),
    ...classroom.assignments.map((a) => ({ kind: "Assignment" as const, title: a.title, chapter: a.lesson.module.position, weight: a.weight, due: a.dueAt })),
  ];
  const total = items.reduce((n, i) => n + Math.max(0, i.weight), 0);
  const graded: GradedItem[] = items.map((i) => ({ ...i, share: total > 0 && i.weight > 0 ? i.weight / total : 0 }));

  // The schedule, a week at a time. A chapter sits in the week it should be
  // finished in, with its exam; an assignment sits in the week it is due.
  const start = classroom.startDate.getTime();
  const end = classroom.endDate.getTime();
  const count = Math.max(1, Math.ceil((end - start + DAY_MS) / (7 * DAY_MS)));
  const weekOf = (date: Date) => Math.min(count - 1, Math.max(0, Math.floor((date.getTime() - start) / (7 * DAY_MS))));
  const weeks: Week[] = Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    from: new Date(start + i * 7 * DAY_MS),
    to: new Date(Math.min(end, start + (i * 7 + 6) * DAY_MS)),
    chapters: [],
    exams: [],
    assignments: [],
  }));
  for (const c of schedule) {
    const week = weeks[weekOf(c.due)];
    week.chapters.push({ position: c.position, title: c.title });
    for (const e of exams) if (e.module.position === c.position && (weightOf.get(e.id) ?? 1) > 0) week.exams.push(e.title);
  }
  for (const a of classroom.assignments) weeks[weekOf(a.dueAt)].assignments.push({ title: a.title, due: a.dueAt });

  const university = course.department?.college?.university ?? null;
  return {
    classroom: {
      id: classroom.id,
      code: classroom.code,
      name: classroom.name,
      status: classroom.status,
      teacherId: classroom.teacherId,
      dates: `${dayText(classroom.startDate)} to ${dayText(classroom.endDate)}`,
      length: durationLabel(classroom.startDate, classroom.endDate),
    },
    course,
    teacher: classroom.teacher,
    home: [university?.name, course.department?.college?.name, course.department?.name].filter(Boolean).join(" · "),
    statements: university?.syllabusStatements ?? "",
    university: university?.name ?? null,
    saved: classroom.syllabus,
    hours: report.totals.hours,
    graded,
    weeks,
  };
}

export type SyllabusData = NonNullable<Awaited<ReturnType<typeof syllabusData>>>;

// A starting list of learning outcomes: the book's first stated objective for
// each chapter, up to a dozen, for the teacher to edit.
export async function starterOutcomes(courseId: number) {
  const lessons = await prisma.lesson.findMany({
    where: { module: { courseId } },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { moduleId: true, summary: true },
  });
  const seen = new Set<number>();
  const lines: string[] = [];
  for (const l of lessons) {
    const s = l.summary as { source?: string; points?: string[] } | null;
    const first = s?.source === "objectives" ? s.points?.[0]?.trim() : undefined;
    if (!first || seen.has(l.moduleId)) continue;
    seen.add(l.moduleId);
    lines.push(first.replace(/[.;]$/, ""));
    if (lines.length === 12) break;
  }
  return lines.join("\n");
}

// The text of a syllabus: what the teacher saved, or the starting text for the form.
export async function syllabusText(data: SyllabusData): Promise<SyllabusText> {
  const s = data.saved;
  if (s) return { description: s.description, outcomes: s.outcomes, contact: s.contact, officeHours: s.officeHours, materials: s.materials, gradingScale: s.gradingScale, policies: s.policies };
  return {
    description: fromOpenStax(data.course)
      ? `This course follows ${data.course.title}, a free textbook by OpenStax. Students read each chapter on this site, practise with the questions at the end of its lessons, and take an exam on each chapter.`
      : `This course is a study of ${data.course.title.replace(/\s*\(KJV\)$/, "")} in ${data.course.sourceBook}. Students read each unit on this site, reflect on the questions at the end of each passage, and meet to discuss it.`,
    outcomes: await starterOutcomes(data.course.id),
    contact: data.teacher.email,
    officeHours: "",
    materials: "",
    gradingScale: DEFAULT_SCALE(data.course.passMark),
    policies: "",
  };
}

// Prose typed into a box, as blocks: blank lines separate them, and a short
// line standing alone, with no full stop, is a heading.
export function blocks(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => ({ heading: !b.includes("\n") && b.length <= 60 && !/[.!?:;,]$/.test(b), text: b }));
}

export const lines = (text: string) => text.split("\n").map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim()).filter(Boolean);
