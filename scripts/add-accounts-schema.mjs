// Adds "who created this account" to prisma/schema.prisma, so a Teacher can
// manage the accounts they created.
// Safe to run more than once: it changes nothing if it is already there.
//   node scripts/add-accounts-schema.mjs
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "prisma/schema.prisma";
let schema = readFileSync(FILE, "utf8");

const found = /^model Learner \{[\s\S]*?^\}/m.exec(schema);
if (!found) throw new Error(`model Learner was not found in ${FILE}`);
if (/^\s*createdById\s/m.test(found[0])) {
  console.log("Account creators are already in the schema. Nothing changed.");
  process.exit(0);
}

const lines = [
  "  createdById Int?",
  '  createdBy Learner? @relation("AccountCreator", fields: [createdById], references: [id], onDelete: SetNull)',
  '  createdAccounts Learner[] @relation("AccountCreator")',
];
const rows = found[0].split("\n");
const firstRule = rows.findIndex((row) => /^\s*@@/.test(row));
let at = firstRule < 0 ? rows.length - 1 : firstRule;
while (at > 1 && rows[at - 1].trim() === "") at--;
rows.splice(at, 0, ...lines);
schema = schema.replace(found[0], rows.join("\n"));

writeFileSync(FILE, schema);
console.log("Added the account creator to the Learner model.");
