// Adds a pass mark to each course in prisma/schema.prisma (70% unless changed).
// Safe to run more than once: it changes nothing if it is already there.
//   node scripts/add-reports-schema.mjs
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "prisma/schema.prisma";
let schema = readFileSync(FILE, "utf8");

const found = /^model Course \{[\s\S]*?^\}/m.exec(schema);
if (!found) throw new Error(`model Course was not found in ${FILE}`);
if (/^\s*passMark\s/m.test(found[0])) {
  console.log("The pass mark is already in the schema. Nothing changed.");
  process.exit(0);
}

// After the last plain field, ahead of the relation lists and any @@ lines.
const rows = found[0].split("\n");
let at = rows.findIndex((row) => /\[\]/.test(row) || /^\s*@@/.test(row));
if (at < 0) at = rows.length - 1;
rows.splice(at, 0, "  passMark       Int          @default(70) // percent an exam's best score must reach to count as passed");
schema = schema.replace(found[0], rows.join("\n"));

writeFileSync(FILE, schema);
console.log("Added passMark to the Course model.");
