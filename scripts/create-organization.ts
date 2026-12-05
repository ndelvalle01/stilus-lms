import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { promisify } from "node:util";
import { prisma } from "../lib/db";

// Adds an organization (a church, a school) to the site, with one Admin
// account for the person who will run it. That person sees and manages only
// their own organization's people, classrooms and results.
//   npx tsx scripts/create-organization.ts
// It asks for the organization's name and for the person's name, email and
// starting password, which the person must change at first sign-in.

const scryptAsync = promisify(scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;
const MIN_PASSWORD = 8;

// The same "salt:hash" form the site's sign-in checks (see hashPassword in lib/auth.ts).
async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scryptAsync(password, salt, 64);
  return `${salt}:${hash.toString("hex")}`;
}

async function main() {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const orgName = (await ask.question("Organization's name: ")).trim().slice(0, 120);
  const name = (await ask.question("Its Admin's name: ")).trim().slice(0, 120);
  const email = (await ask.question("Its Admin's email (used to sign in): ")).trim().toLowerCase().slice(0, 200);
  const password = await ask.question(`Starting password (at least ${MIN_PASSWORD} characters; it will show as you type): `);
  ask.close();

  const stop = (message: string) => {
    console.error(`${message} Nothing was created.`);
    process.exitCode = 1;
  };
  if (!orgName) return stop("The organization needs a name.");
  if (!name || !email.includes("@")) return stop("A name and a valid email address are needed.");
  if (password.length < MIN_PASSWORD) return stop(`The password needs at least ${MIN_PASSWORD} characters.`);
  if (await prisma.organization.findFirst({ where: { name: { equals: orgName, mode: "insensitive" } } })) {
    return stop(`There is already an organization named ${orgName}.`);
  }
  if (await prisma.learner.findUnique({ where: { email } })) {
    return stop(`An account with the email ${email} already exists, and an email can belong to one organization only.`);
  }

  const passwordHash = await hashPassword(password);
  // Both rows or neither: an organization nobody can sign in to is of no use.
  const organization = await prisma.$transaction(async (tx) => {
    const made = await tx.organization.create({ data: { name: orgName } });
    await tx.learner.create({
      data: { name, email, role: "ADMIN", passwordHash, mustChangePassword: true, organizationId: made.id },
    });
    return made;
  });
  console.log(`Created ${organization.name} with ${name} <${email}> as its Admin. Pass on the email and starting password.`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
