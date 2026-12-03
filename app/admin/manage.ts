import { prisma } from "@/lib/db";
import { courseIdsFor, onlyCourses } from "@/lib/access";
import { isLeadership } from "@/lib/entitlements";

type Person = { id: number; role: unknown };
type Account = { id: number; role: unknown; createdById: number | null };

// May this person change that account's role, courses or password?
// The Admin manages everyone except himself and never another Admin.
// Anyone else manages the accounts they created, until the Admin makes one a
// Department Chair, Dean or President: from then on only the Admin manages it.
export function manages(me: Person, account: Account) {
  if (account.id === me.id || account.role === "ADMIN") return false;
  if (me.role === "ADMIN") return true;
  return account.createdById === me.id && !isLeadership(account.role);
}

// The courses a person may hand out: the Admin any course, a Teacher only their own.
export async function assignableCourses(me: Person) {
  return prisma.course.findMany({
    where: onlyCourses(await courseIdsFor(me)),
    orderBy: { title: "asc" },
    select: { id: true, title: true, slug: true },
  });
}
