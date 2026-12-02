import { prisma } from "../lib/db";
import { nextCode } from "../lib/classroom-ids";

// Gives an ID to every classroom that has none, oldest first. Safe to run again:
// classrooms that already have an ID are left alone.
//   npx tsx scripts/assign-classroom-ids.ts
async function main() {
  const rooms = await prisma.classroom.findMany({
    where: { code: null },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
    select: { id: true, name: true, startDate: true, course: { select: { slug: true } } },
  });
  for (const r of rooms) {
    const code = await nextCode(r.course, r.startDate);
    await prisma.classroom.update({ where: { id: r.id }, data: { code } });
    console.log(`${code}  ${r.name}`);
  }
  console.log(rooms.length === 0 ? "Every classroom already has an ID." : `Gave an ID to ${rooms.length} ${rooms.length === 1 ? "classroom" : "classrooms"}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
