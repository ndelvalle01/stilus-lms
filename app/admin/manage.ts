import { prisma } from "@/lib/db";
import { courseIdsFor, onlyCourses } from "@/lib/access";

type Person = { id: number; role: unknown };
type Account = { id: number; role: unknown; createdById: number | null };

// May this person change that account's role, courses or password?
// The Admin manages everyone except himself and never another Admin.
// A Teacher manages the accounts they created.
export function manages(me: Person, account: Account) {
  if (account.id === me.id || account.role === "ADMIN") return false;
  return me.role === "ADMIN" || account.createdById === me.id;
}

// The courses a person may hand out: the Admin any course, a Teacher only their own.
export async function assignableCourses(me: Person) {
  return prisma.course.findMany({
    where: onlyCourses(await courseIdsFor(me)),
    orderBy: { title: "asc" },
    select: { id: true, title: true },
  });
}
