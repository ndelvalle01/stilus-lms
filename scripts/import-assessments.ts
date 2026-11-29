import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../lib/db";
import { CONTENT_DIR as CONTENT, bookFromArgs } from "../lib/books";

const BOOK = bookFromArgs();

// The authoring rules. Exercise files are named after a section (m59747.md);
// exam files are named after a chapter (chapter-01.md).
const KINDS = [
  { kind: "EXERCISE", dir: "exercises", min: 2, max: 4 },
  { kind: "EXAM", dir: "exams", min: 3, max: 6 },
] as const;

type ParsedQuestion = {
  prompt: string;
  explanation: string;
  choices: { text: string; isCorrect: boolean }[];
  line: number;
};

function parse(file: string, source: string, min: number, max: number) {
  function fail(line: number, message: string): never {
    throw new Error(`${file} line ${line}: ${message}`);
  }

  let title = "";
  let timeLimit: number | null = null;
  const questions: ParsedQuestion[] = [];

  // Where extra lines go: the question, choice or explanation written last.
  let add: ((more: string) => void) | null = null;
  let inCode = false;

  source.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const n = i + 1;

    // A block between two ``` lines is code: kept exactly, line breaks and all.
    if (line.startsWith("```")) {
      if (!add) fail(n, "a code block must follow a Q:, choice or Why: line");
      add(inCode ? "```" : "\n```\n");
      inCode = !inCode;
      return;
    }
    if (inCode) {
      add!(`${raw.replace(/\s+$/, "")}\n`);
      return;
    }

    if (!line || line.startsWith("<!--")) return; // blank lines and comments
    const current = questions[questions.length - 1];
    const time = line.match(/^Time:\s*(\d+)/i);

    if (line.startsWith("#")) {
      title = line.replace(/^#+\s*/, "");
    } else if (time && !current) {
      timeLimit = Number(time[1]);
    } else if (/^Q:/i.test(line)) {
      const q: ParsedQuestion = { prompt: line.slice(2).trim(), explanation: "", choices: [], line: n };
      questions.push(q);
      add = (more) => (q.prompt += more);
    } else if (!current) {
      fail(n, "expected a line starting with Q:");
    } else if (line.startsWith("+")) {
      // More text for the item above, used after a code block.
      if (!add) fail(n, "a + line must follow a Q:, choice or Why: line");
      add(`\n${line.slice(1).trim()}`);
    } else if (line.startsWith("*") || line.startsWith("-")) {
      const choice = { text: line.slice(1).trim(), isCorrect: line.startsWith("*") };
      current.choices.push(choice);
      add = (more) => (choice.text += more);
    } else if (/^Why:/i.test(line)) {
      current.explanation = line.slice(4).trim();
      add = (more) => (current.explanation += more);
    } else {
      fail(n, "line must start with Q:, *, -, +, Why: or ```");
    }
  });
  if (inCode) fail(source.split(/\r?\n/).length, "a code block was opened with ``` and never closed");

  if (questions.length === 0) fail(1, "no questions found");
  for (const q of questions) {
    const correct = q.choices.filter((c) => c.isCorrect).length;
    q.prompt = q.prompt.trim();
    q.explanation = q.explanation.trim();
    for (const c of q.choices) c.text = c.text.trim();
    if (!q.prompt) fail(q.line, "question text is empty");
    if (q.choices.some((c) => !c.text)) fail(q.line, "a choice is empty");
    if (q.choices.length < min || q.choices.length > max) {
      fail(q.line, `needs ${min} to ${max} choices, found ${q.choices.length}`);
    }
    if (correct !== 1) fail(q.line, `needs exactly one correct choice marked with *, found ${correct}`);
    if (!q.explanation) fail(q.line, "missing a Why: line");
  }
  return { title, timeLimit, questions };
}

// Works out which chapter (and, for exercises, which lesson) a file belongs to.
async function target(kind: string, file: string) {
  const name = path.basename(file, ".md");
  if (kind === "EXERCISE") {
    const lesson = await prisma.lesson.findFirst({
      where: { sourceUrl: `modules/${name}/index.cnxml`, module: { course: { slug: BOOK } } },
    });
    if (!lesson) throw new Error(`${file}: no lesson found for ${name} in ${BOOK}`);
    return { moduleId: lesson.moduleId, lessonId: lesson.id, label: lesson.title };
  }
  const chapter = Number(name.match(/^chapter-(\d+)$/)?.[1]);
  if (!chapter) throw new Error(`${file}: exam files must be named chapter-NN.md`);
  const course = await prisma.course.findUnique({ where: { slug: BOOK } });
  const mod = course
    ? await prisma.module.findUnique({
        where: { courseId_position: { courseId: course.id, position: chapter } },
      })
    : null;
  if (!mod) throw new Error(`${file}: no chapter ${chapter} found in ${BOOK}`);
  return { moduleId: mod.id, lessonId: null, label: `Chapter ${chapter}: ${mod.title}` };
}

async function main() {
  for (const rule of KINDS) {
    const dir = path.join(CONTENT, rule.dir, BOOK);
    if (!existsSync(dir)) continue;

    for (const file of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
      const parsed = parse(file, readFileSync(path.join(dir, file), "utf8"), rule.min, rule.max);
      const { moduleId, lessonId, label } = await target(rule.kind, file);
      const data = {
        title: parsed.title || `${rule.kind === "EXAM" ? "Exam" : "Exercises"}: ${label}`,
        timeLimitMinutes: parsed.timeLimit,
      };

      const existing = await prisma.assessment.findFirst({
        // authorId null: only imported assessments. A teacher's exam in the same chapter is left alone.
        where: { kind: rule.kind, moduleId, lessonId, authorId: null },
      });
      const assessment = existing
        ? await prisma.assessment.update({ where: { id: existing.id }, data })
        : await prisma.assessment.create({ data: { kind: rule.kind, moduleId, lessonId, ...data } });

      for (const [i, q] of parsed.questions.entries()) {
        const qData = { prompt: q.prompt, explanation: q.explanation };
        const question = await prisma.question.upsert({
          where: { assessmentId_position: { assessmentId: assessment.id, position: i + 1 } },
          update: qData,
          create: { assessmentId: assessment.id, position: i + 1, ...qData },
        });
        for (const [j, c] of q.choices.entries()) {
          await prisma.choice.upsert({
            where: { questionId_position: { questionId: question.id, position: j + 1 } },
            update: c,
            create: { questionId: question.id, position: j + 1, ...c },
          });
        }
        await prisma.choice.deleteMany({
          where: { questionId: question.id, position: { gt: q.choices.length } },
        });
      }
      await prisma.question.deleteMany({
        where: { assessmentId: assessment.id, position: { gt: parsed.questions.length } },
      });
      console.log(`${rule.kind} ${file}: ${parsed.questions.length} question(s) -> ${label}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
