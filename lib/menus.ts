import { prisma, system } from "./db";
import { isPlatformAdmin, peopleScope } from "./org";
import { RESOURCES, asRole, can } from "./entitlements";
import { TEACHER_GUIDE_URL } from "./site";
import { courseIdsFor, onlyCourses } from "./access";

// The staff bar groups its pages under parents. Campus is in lib/campus.ts;
// this file holds the other two: Teaching (Exam Builder, Reports) and
// Administration (Accounts, Entitlements). Each parent has a page of its own
// that lists its pages as cards.

type Person = { id: number; role: unknown; organizationId?: number; organization?: { isHome: boolean } | null };
export type MenuLink = { id: string; href: string; label: string; note: string };

export const TEACHING = { href: "/teaching", label: "Teaching" } as const;
export const ADMINISTRATION = { href: "/admin", label: "Administration" } as const;

const EXAM_BUILDER: MenuLink = {
  id: "exams",
  href: "/teach",
  label: "Exam Builder",
  note: "Write chapter exams from the lessons, have another teacher verify them, and publish them to a course.",
};
const REPORTS: MenuLink = {
  id: "reports",
  href: "/reports",
  label: "Reports",
  note: "Student progress, exam analysis and each course's pass mark.",
};
const ACCOUNTS: MenuLink = {
  id: "accounts",
  href: "/admin/users",
  label: "Accounts",
  note: "Create Teacher and Student accounts, assign their courses and reset passwords.",
};
const ORGANIZATIONS: MenuLink = {
  id: "organizations",
  href: "/admin/organizations",
  label: "Organizations and licences",
  note: "The organizations on this site, and which may use books whose licence forbids commercial use.",
};
const ENTITLEMENTS: MenuLink = {
  id: "entitlements",
  href: "/admin/entitlements",
  label: "Entitlements",
  note: "What each role may create, read, update, delete and assign.",
};

// The teacher guide, on the company site. Every role but Student sees it: the
// leadership roles and the Admin can do what a Teacher can. An unknown role
// counts as Student, so it is left out.
export const TEACHER_GUIDE = { href: TEACHER_GUIDE_URL, label: "Teacher guide" } as const;
export const showsTeacherGuide = (me: { role: unknown }) => asRole(me.role) !== "LEARNER";

// The Teaching pages this person may open. Same rules as the pages themselves.
export async function teachingLinks(me: Person): Promise<MenuLink[]> {
  const [exams, reports] = await Promise.all([can(me, "exam", "read"), can(me, "report", "read")]);
  return [...(exams ? [EXAM_BUILDER] : []), ...(reports ? [REPORTS] : [])];
}

// The Administration pages this person may open.
export async function adminLinks(me: Person): Promise<MenuLink[]> {
  const [accounts, table] = await Promise.all([can(me, "user", "read"), can(me, "entitlement", "read")]);
  const platform = me.organizationId !== undefined && isPlatformAdmin({ organizationId: me.organizationId, role: me.role, organization: me.organization });
  return [...(accounts ? [ACCOUNTS] : []), ...(table ? [ENTITLEMENTS] : []), ...(platform ? [ORGANIZATIONS] : [])];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// A short figure for each Teaching card, limited to the courses this person has.
export async function teachingCounts(me: Person, links: MenuLink[]): Promise<Record<string, string>> {
  const has = (id: string) => links.some((l) => l.id === id);
  const inMyCourses = onlyCourses(await courseIdsFor(me));
  const built = { kind: "EXAM" as const, authorId: { not: null }, module: { course: inMyCourses } };
  const [exams, inReview, courses] = await Promise.all([
    has("exams") ? prisma.assessment.count({ where: built }) : 0,
    has("exams") ? prisma.assessment.count({ where: { ...built, status: "IN_REVIEW" } }) : 0,
    has("reports")
      ? prisma.course.count({ where: { ...inMyCourses, enrollments: { some: { learner: { role: "LEARNER", ...(await peopleScope()) } } } } })
      : 0,
  ]);
  return {
    exams: `${plural(exams, "exam", "exams")} written, ${inReview} awaiting review`,
    reports: `${plural(courses, "course", "courses")} with students`,
  };
}

// A short figure for each Administration card.
export async function adminCounts(me: Person, links: MenuLink[]): Promise<Record<string, string>> {
  const accounts = links.some((l) => l.id === "accounts")
    ? await prisma.learner.count({ where: me.role === "ADMIN" ? {} : { OR: [{ id: me.id }, { createdById: me.id }] } })
    : 0;
  return {
    accounts: plural(accounts, "account", "accounts"),
    entitlements: `${RESOURCES.length} resources, 3 roles`,
    organizations: links.some((l) => l.id === "organizations") ? plural(await system.organization.count(), "organization", "organizations") : "",
  };
}
