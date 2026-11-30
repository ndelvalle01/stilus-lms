import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { promisify } from "node:util";
import { prisma } from "../lib/db";

// Sets a temporary password for any account, the Admin's included, from the
// server's command line. This is the way back in when the Admin has forgotten
// the password, since the site sends no email.
//   npx tsx scripts/reset-password.ts
// The account is signed out everywhere and must choose a new password at the next sign-in.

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
  const email = (await ask.question("Email of the account: ")).trim().toLowerCase();
  const account = await prisma.learner.findUnique({ where: { email } });
  if (!account) {
    ask.close();
    console.error(`No account has the email ${email}. Nothing was changed.`);
    process.exitCode = 1;
    return;
  }
  const password = await ask.question(
    `Temporary password for ${account.name} (at least ${MIN_PASSWORD} characters; it will show as you type): `
  );
  ask.close();
  if (password.length < MIN_PASSWORD) {
    console.error(`The password needs at least ${MIN_PASSWORD} characters. Nothing was changed.`);
    process.exitCode = 1;
    return;
  }

  await prisma.$transaction([
    prisma.learner.update({
      where: { id: account.id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: true },
    }),
    prisma.session.deleteMany({ where: { learnerId: account.id } }),
    prisma.signInAttempt.deleteMany({ where: { key: `email:${email}` } }),
  ]);
  console.log(`Password reset for ${account.name} <${email}>. They are signed out and must choose a new password at the next sign-in.`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
