// Organizations: the helpers a page uses where it reaches an organization's
// rows through a shared table. lib/db.ts narrows every query on an
// organization's own tables; these narrow the rows nested inside a query on a
// course, a chapter or a lesson, which lib/db.ts cannot see.

import { currentTenant } from "./db";

type Member = { organizationId: number; role: unknown; organization?: { isHome: boolean } | null };

// Rows that carry the organization themselves: classrooms, departments, references.
export const inMyOrg = (me: { organizationId: number }) => ({ organizationId: me.organizationId });

// Rows that belong to a person: enrolments, attempts, progress.
export const byMyPeople = (me: { organizationId: number }) => ({ learner: { organizationId: me.organizationId } });

// Exams and exercises: the ones supplied with the book, and this organization's own.
export const examsForMe = (me: { organizationId: number }) => ({ OR: [{ organizationId: null }, { organizationId: me.organizationId }] });

// The platform Admin runs the whole site: the Admin of the home organization.
export const isPlatformAdmin = (me: Member | null) => me !== null && me.role === "ADMIN" && me.organization?.isHome === true;

// The same filter as examsForMe, for code that has no signed-in person to hand:
// it is worked out from the request. Spread it into the "where" of a list of
// exams nested under a chapter or a lesson.
export async function examScope(): Promise<{ OR?: { organizationId: number | null }[] }> {
  const tenant = await currentTenant();
  if (tenant.kind === "system") return {};
  return { OR: [{ organizationId: null }, { organizationId: tenant.kind === "org" ? tenant.id : -1 }] };
}

// A filter for rows that point at a course (an enrolment, a course's place in
// a department), where they are nested inside another query: it leaves out
// courses whose licence forbids commercial use unless this organization is
// cleared for them. lib/db.ts does the same for queries made directly.
export async function licenceScope(): Promise<{ course?: { nonCommercial: boolean } }> {
  const tenant = await currentTenant();
  if (tenant.kind === "system" || (tenant.kind === "org" && tenant.nonCommercial === true)) return {};
  return { course: { nonCommercial: false } };
}

// A filter on a person, for people nested under a shared table (a course's
// enrolments): only this organization's people. Spread it into the "where".
export async function peopleScope(): Promise<{ organizationId?: number }> {
  const tenant = await currentTenant();
  if (tenant.kind === "system") return {};
  return { organizationId: tenant.kind === "org" ? tenant.id : -1 };
}
