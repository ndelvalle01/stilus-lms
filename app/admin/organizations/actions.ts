"use server";

import { redirect } from "next/navigation";
import { system } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { isPlatformAdmin } from "@/lib/org";

const PAGE = "/admin/organizations";
function done(kind: "ok" | "error", message: string): never {
  redirect(`${PAGE}?${kind}=${encodeURIComponent(message)}`);
}

// Only the platform's Admin reaches these. They work across organizations, so
// they use the unfiltered database, after that check.
async function platformAdmin() {
  const me = await requireLearner();
  if (!isPlatformAdmin(me)) done("error", "Only the platform's Admin changes this.");
  return me;
}

// Lets an organization use, or stops it using, courses whose licence forbids commercial use.
export async function setNonCommercialUse(formData: FormData) {
  await platformAdmin();
  const id = Number(formData.get("organizationId"));
  const allow = formData.get("allow") === "yes";
  const organization = Number.isInteger(id) ? await system.organization.findUnique({ where: { id }, select: { name: true } }) : null;
  if (!organization) done("error", "That organization was not found.");
  await system.organization.update({ where: { id }, data: { nonCommercialUse: allow } });
  done(
    "ok",
    allow
      ? `${organization.name} may now use non-commercial courses.`
      : `${organization.name} no longer sees non-commercial courses. Its records for them are kept and return if you switch this back on.`,
  );
}

// Marks a course as one whose licence forbids commercial use, or clears the mark.
export async function setCourseNonCommercial(formData: FormData) {
  await platformAdmin();
  const id = Number(formData.get("courseId"));
  const mark = formData.get("mark") === "yes";
  const course = Number.isInteger(id) ? await system.course.findUnique({ where: { id }, select: { title: true } }) : null;
  if (!course) done("error", "That course was not found.");
  await system.course.update({ where: { id }, data: { nonCommercial: mark } });
  done("ok", mark ? `${course.title} is now marked non-commercial.` : `${course.title} is now marked as cleared for commercial use.`);
}
