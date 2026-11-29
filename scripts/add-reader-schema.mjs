// Adds the reader features to prisma/schema.prisma: search text on lessons,
// and the LessonVisit, Highlight and Bookmark tables.
// Safe to run more than once: it changes nothing if they are already there.
//   node scripts/add-reader-schema.mjs
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "prisma/schema.prisma";
let schema = readFileSync(FILE, "utf8");

if (/^model LessonVisit\b/m.test(schema)) {
  console.log("Reader tables are already in the schema. Nothing changed.");
  process.exit(0);
}

// Inserts field lines into a model: after its last field, ahead of any @@ lines.
function addToModel(name, lines) {
  const found = new RegExp(`^model ${name} \\{[\\s\\S]*?^\\}`, "m").exec(schema);
  if (!found) throw new Error(`model ${name} was not found in ${FILE}`);
  const block = found[0];
  const wanted = lines.filter((line) => !new RegExp(`^\\s*${line.trim().split(/\s+/)[0]}\\s`, "m").test(block));
  const rows = block.split("\n");
  const firstRule = rows.findIndex((row) => /^\s*@@/.test(row));
  let at = firstRule < 0 ? rows.length - 1 : firstRule;
  while (at > 1 && rows[at - 1].trim() === "") at--; // keep the blank line above the @@ lines
  rows.splice(at, 0, ...wanted);
  const patched = rows.join("\n");
  schema = schema.replace(block, patched);
}

addToModel("Lesson", [
  '  searchText String @default("")',
  "  visits LessonVisit[]",
  "  highlights Highlight[]",
  "  bookmarks Bookmark[]",
]);
addToModel("Learner", ["  visits LessonVisit[]", "  highlights Highlight[]", "  bookmarks Bookmark[]"]);

schema =
  schema.trimEnd() +
  `

// The page of a lesson a learner last had open ("Continue where you left off").
model LessonVisit {
  id        Int      @id @default(autoincrement())
  learnerId Int
  lessonId  Int
  page      Int      @default(1)
  updatedAt DateTime @updatedAt
  learner   Learner  @relation(fields: [learnerId], references: [id], onDelete: Cascade)
  lesson    Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)

  @@unique([learnerId, lessonId])
  @@index([learnerId, updatedAt])
}

// A passage a learner marked, with an optional note. The passage is located by
// its character positions in the page's text, and by its wording as a fallback.
model Highlight {
  id          Int      @id @default(autoincrement())
  learnerId   Int
  lessonId    Int
  page        Int
  startOffset Int
  endOffset   Int
  quote       String
  note        String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  learner     Learner  @relation(fields: [learnerId], references: [id], onDelete: Cascade)
  lesson      Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)

  @@index([learnerId, lessonId])
}

model Bookmark {
  id        Int      @id @default(autoincrement())
  learnerId Int
  lessonId  Int
  page      Int
  createdAt DateTime @default(now())
  learner   Learner  @relation(fields: [learnerId], references: [id], onDelete: Cascade)
  lesson    Lesson   @relation(fields: [lessonId], references: [id], onDelete: Cascade)

  @@unique([learnerId, lessonId, page])
}
`;

writeFileSync(FILE, schema);
console.log("Added searchText, LessonVisit, Highlight and Bookmark to the schema.");
