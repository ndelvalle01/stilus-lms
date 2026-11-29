import { prisma } from "../lib/db";
import { htmlToText } from "../lib/text";

// Fills in the plain-text copy of every lesson that search reads.
// Lessons imported from now on get theirs automatically; this catches up
// the ones imported earlier. Safe to run again at any time.
async function main() {
  const lessons = await prisma.lesson.findMany({ select: { id: true } });
  let done = 0;
  for (const { id } of lessons) {
    const lesson = await prisma.lesson.findUnique({ where: { id }, select: { content: true } });
    if (!lesson) continue;
    await prisma.lesson.update({ where: { id }, data: { searchText: htmlToText(lesson.content) } });
    done++;
    if (done % 500 === 0) console.log(`${done} of ${lessons.length} lessons indexed`);
  }
  console.log(`Search text built for ${done} lessons`);
}

main().finally(() => prisma.$disconnect());
