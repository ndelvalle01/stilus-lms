// Adds the Exam Builder to prisma/schema.prisma: roles, the entitlements
// table, and the fields that track an exam from draft to published.
// Safe to run more than once: it changes nothing if they are already there.
//   node scripts/add-exam-builder-schema.mjs
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "prisma/schema.prisma";
let schema = readFileSync(FILE, "utf8");

if (/^model Entitlement\b/m.test(schema)) {
  console.log("The Exam Builder is already in the schema. Nothing changed.");
  process.exit(0);
}

// Inserts field lines into a model: after its last field, ahead of any @@ lines.
function addToModel(name, lines) {
  const found = new RegExp(`^model ${name} \\{[\\s\\S]*?^\\}`, "m").exec(schema);
  if (!found) throw new Error(`model ${name} was not found in ${FILE}`);
  const rows = found[0].split("\n");
  const has = (line) => new RegExp(`^\\s*${line.trim().split(/\s+/)[0]}\\s`, "m").test(found[0]);
  const wanted = lines.filter((line) => !has(line));
  const firstRule = rows.findIndex((row) => /^\s*@@/.test(row));
  let at = firstRule < 0 ? rows.length - 1 : firstRule;
  while (at > 1 && rows[at - 1].trim() === "") at--; // keep the blank line above the @@ lines
  rows.splice(at, 0, ...wanted);
  schema = schema.replace(found[0], rows.join("\n"));
}

addToModel("Learner", [
  "  role Role @default(LEARNER)",
  '  authoredExams Assessment[] @relation("ExamAuthor")',
  '  verifiedExams Assessment[] @relation("ExamVerifier")',
  '  verifiedQuestions Question[] @relation("QuestionVerifier")',
]);
addToModel("Assessment", [
  "  status ExamStatus @default(PUBLISHED)",
  "  authorId Int?",
  "  verifiedById Int?",
  "  verifiedAt DateTime?",
  "  publishedAt DateTime?",
  "  reviewNote String?",
  "  createdAt DateTime @default(now())",
  "  updatedAt DateTime @default(now()) @updatedAt",
  '  author Learner? @relation("ExamAuthor", fields: [authorId], references: [id], onDelete: SetNull)',
  '  verifiedBy Learner? @relation("ExamVerifier", fields: [verifiedById], references: [id], onDelete: SetNull)',
]);
addToModel("Question", [
  "  sourceLessonId Int?",
  "  verifiedById Int?",
  "  verifiedAt DateTime?",
  '  sourceLesson Lesson? @relation("QuestionSource", fields: [sourceLessonId], references: [id], onDelete: SetNull)',
  '  verifiedBy Learner? @relation("QuestionVerifier", fields: [verifiedById], references: [id], onDelete: SetNull)',
]);
addToModel("Lesson", ['  sourcedQuestions Question[] @relation("QuestionSource")']);

schema =
  schema.trimEnd() +
  `

// What an account may do: a learner studies, a teacher builds exams, the Admin has full control.
enum Role {
  LEARNER
  TEACHER
  ADMIN
}

// The life of a teacher's exam. Imported exams are PUBLISHED from the start.
enum ExamStatus {
  DRAFT
  IN_REVIEW
  VERIFIED
  PUBLISHED
  RETIRED
}

// The CRUDA table: for each role and resource, whether it may
// Create, Read, Update, Delete and Assign.
model Entitlement {
  id        Int     @id @default(autoincrement())
  role      Role
  resource  String
  canCreate Boolean @default(false)
  canRead   Boolean @default(false)
  canUpdate Boolean @default(false)
  canDelete Boolean @default(false)
  canAssign Boolean @default(false)

  @@unique([role, resource])
}
`;

writeFileSync(FILE, schema);
console.log("Added roles, the Entitlement table and exam status fields to the schema.");
