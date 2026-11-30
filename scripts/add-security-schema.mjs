// Adds what the sign-in protections need to prisma/schema.prisma:
//   - Learner.mustChangePassword: set when someone else chose the password
//   - SignInAttempt: one row per failed sign-in, used to slow down guessing
// Safe to run more than once.   node scripts/add-security-schema.mjs
import { readFileSync, writeFileSync } from "node:fs";

const file = "prisma/schema.prisma";
let schema = readFileSync(file, "utf8");
const before = schema;

if (!/mustChangePassword/.test(schema)) {
  const learner = schema.match(/model Learner \{[\s\S]*?\n\}/);
  if (!learner) throw new Error("model Learner not found in " + file);
  const withField = learner[0].replace(
    /\n\}$/,
    "\n  mustChangePassword Boolean @default(false) // true while the password is one someone else chose\n}"
  );
  schema = schema.replace(learner[0], withField);
}

if (!/model SignInAttempt/.test(schema)) {
  schema =
    schema.trimEnd() +
    `

// A failed sign-in or password check. Rows older than the lock window are deleted as new ones arrive.
model SignInAttempt {
  id  Int      @id @default(autoincrement())
  key String // "email:<address>", "ip:<address>" or "account:<id>"
  at  DateTime @default(now())

  @@index([key, at])
}
`;
}

if (schema === before) console.log("Schema already has the sign-in protections. Nothing changed.");
else {
  writeFileSync(file, schema);
  console.log("Added mustChangePassword and SignInAttempt to " + file);
}
