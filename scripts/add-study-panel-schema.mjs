// Adds the study panel's page notes to prisma/schema.prisma: the PageNote table.
// Safe to run more than once: it changes nothing if it is already there.
//   node scripts/add-study-panel-schema.mjs
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "prisma/schema.prisma";
let schema = readFileSync(FILE, "utf8");

if (/^model PageNote\b/m.test(schema)) {
  console.log("PageNote is already in the schema. Nothing changed.");
  process.exit(0);
}

// Inserts a field line into a model: after its last field, ahead of any @@ lines.
function addToModel(name, line) {
  const found = new RegExp(`^model ${name} \\{[\\s\\S]*?^\\}`, "m").exec(schema);
  if (!found) throw new Error(`model ${name} was not found in ${FILE}`);
  const rows = found[0].split("\n");
  const firstRule = rows.findIndex((row) => /^\s*@@/.test(row));
  let at = firstRule < 0 ? rows.length - 1 : firstRule;
  while (at > 1 && rows[at - 1].trim() === "") at--; // keep the blank line above the @@ lines
  rows.splice(at, 0, line);
  schema = schema.replace(found[0], rows.join("\n"));
}

addToModel("Lesson", "  pageNotes PageNote[]");
addToModel("Learner", "  pageNotes PageNote[]");

schema =
  schema.trimEnd() +
  `

// A learner's free-standing note for one page of a lesson.
model PageNote {
  id        Int      @id @default(autoincrement())
  learnerId Int
  lessonId  Int
  page      Int
  body      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  learner   Learner  @relation(fields: [learnerId], references: [id], onDelete: Cascade)
  lesson    Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)

  @@unique([learnerId, lessonId, page])
}
`;

writeFileSync(FILE, schema);
console.log("Added PageNote to the schema.");
