import { prisma } from "../lib/db";

// Makes one account the Admin, with full control of the platform.
// There is one Admin: if another account holds the role, this refuses unless
// --replace is given, in which case the former Admin becomes a Teacher.
//   npx tsx scripts/make-admin.ts <email> [--replace]
async function main() {
  const email = process.argv[2];
  const replace = process.argv.includes("--replace");
  if (!email || email.startsWith("--")) {
    console.error("Usage: npx tsx scripts/make-admin.ts <email> [--replace]");
    process.exitCode = 1;
    return;
  }
  const person = await prisma.learner.findUnique({ where: { email } });
  if (!person) {
    console.error(`No account with the email ${email}. Create it on the Users and entitlements page first.`);
    process.exitCode = 1;
    return;
  }
  // Each organization has its own Admin, so only this person's organization is looked at.
  const sameOrg = { organizationId: person.organizationId };
  const others = await prisma.learner.findMany({ where: { role: "ADMIN", id: { not: person.id }, ...sameOrg } });
  if (others.length > 0 && !replace) {
    console.error(`${others[0].email} is already the Admin. Add --replace to hand the role over.`);
    process.exitCode = 1;
    return;
  }
  await prisma.$transaction([
    prisma.learner.updateMany({ where: { role: "ADMIN", id: { not: person.id }, ...sameOrg }, data: { role: "TEACHER" } }),
    prisma.learner.update({ where: { id: person.id }, data: { role: "ADMIN" } }),
  ]);
  console.log(`${person.name} <${person.email}> is now the Admin.`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
