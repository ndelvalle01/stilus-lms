import { readFileSync } from "node:fs";
import { RULES, SHARED_TABLES } from "../lib/db";

// Checks that every table in the schema has been placed: either it holds an
// organization's rows and has a rule in lib/db.ts, or it is named there as
// shared by every organization. Run it after adding a table:
//
//   npx tsx scripts/check-tenancy.ts
//
// It reads only the schema file; it does not touch the database.

const schema = readFileSync("prisma/schema.prisma", "utf8");
const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map((m) => ({ name: m[1], body: m[2] }));
const problems: string[] = [];

for (const { name, body } of models) {
  if (name === "Organization") continue;
  const rule = RULES[name];
  const shared = SHARED_TABLES.includes(name);
  if (!rule && !shared) problems.push(`${name}: not placed. Give it a rule in lib/db.ts, or add it to SHARED_TABLES.`);
  if (rule && shared) problems.push(`${name}: listed both as an organization's table and as shared.`);
  const hasColumn = /^\s*organizationId\s+Int/m.test(body);
  if (rule && rule.kind !== "via" && !hasColumn) problems.push(`${name}: its rule expects an organizationId column, and the schema has none.`);
  if (rule?.kind === "via") {
    if (!new RegExp(`^\\s*${rule.path[0]}\\s+\\w+\\??\\s+@relation`, "m").test(body)) problems.push(`${name}: its rule goes through "${rule.path[0]}", which is not a relation of the table.`);
    for (const c of rule.check) if (!new RegExp(`^\\s*${c.field}\\s+Int`, "m").test(body)) problems.push(`${name}: its rule checks "${c.field}", which is not a column of the table.`);
  }
  if (shared && hasColumn) problems.push(`${name}: has an organizationId column and is listed as shared.`);
}
for (const name of [...Object.keys(RULES), ...SHARED_TABLES]) if (!models.some((m) => m.name === name)) problems.push(`${name}: named in lib/db.ts, and the schema has no such table.`);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`All ${models.length} tables are placed: ${Object.keys(RULES).length} hold an organization's rows, ${SHARED_TABLES.length} are shared, and Organization itself.`);
}
