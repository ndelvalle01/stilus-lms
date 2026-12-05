import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { promisify } from "node:util";
import { prisma } from "../lib/db";

// Creates the first account on a new installation and makes it the Admin.
// The site has no public registration, so this is how a fresh install gets
// its first sign-in. It asks for a name, an email and a password.
//   npx tsx scripts/create-admin.ts
// It refuses if an Admin already exists; use scripts/make-admin.ts to hand the role over.

const scryptAsync = promisify(scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;
const MIN_PASSWORD = 8;

// The same "salt:hash" form the site's sign-in checks (see hashPassword in lib/auth.ts).
async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scryptAsync(password, salt, 64);
  return `${salt}:${hash.toString("hex")}`;
}

async function main() {
  const existing = await prisma.learner.findFirst({ where: { role: "ADMIN", organization: { isHome: true } } });
  if (existing) {
    console.error(`${existing.email} is already the Admin. Nothing was created.`);
    process.exitCode = 1;
    return;
  }

  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const name = (await ask.question("Admin's name: ")).trim();
  const email = (await ask.question("Email (used to sign in): ")).trim().toLowerCase();
  const password = await ask.question(`Password (at least ${MIN_PASSWORD} characters; it will show as you type): `);
  ask.close();

  if (!name || !email.includes("@")) {
    console.error("A name and a valid email address are needed. Nothing was created.");
    process.exitCode = 1;
    return;
  }
  if (password.length < MIN_PASSWORD) {
    console.error(`The password needs at least ${MIN_PASSWORD} characters. Nothing was created.`);
    process.exitCode = 1;
    return;
  }
  if (await prisma.learner.findUnique({ where: { email } })) {
    console.error(`An account with the email ${email} already exists. Use scripts/make-admin.ts to make it the Admin.`);
    process.exitCode = 1;
    return;
  }

  // The first Admin runs the whole site: the Admin of the home organization.
  const home = await prisma.organization.findFirst({ where: { isHome: true }, select: { id: true } });
  if (!home) {
    console.error("There is no home organization yet. Run `npx prisma migrate deploy` first. Nothing was created.");
    process.exitCode = 1;
    return;
  }
  await prisma.learner.create({
    data: { name, email, role: "ADMIN", passwordHash: await hashPassword(password), organizationId: home.id },
  });
  console.log(`Created ${name} <${email}> as the Admin. Sign in at the site's /login page.`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
