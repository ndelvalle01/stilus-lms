"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { ACTIONS, COLUMN, RESOURCES, can } from "@/lib/entitlements";

// Returns to the page with a message shown at the top.
function done(kind: "ok" | "error", message: string): never {
  redirect(`/admin?${kind}=${encodeURIComponent(message)}`);
}

// Changes an account between Learner and Teacher. The Admin role is never
// given or taken here: there is one Admin, set with scripts/make-admin.ts.
export async function setRole(formData: FormData) {
  const me = await requireLearner();
  if (!(await can(me, "user", "assign"))) done("error", "Your role does not allow changing roles.");
  const id = Number(formData.get("learnerId"));
  const role = formData.get("role");
  if (role !== "LEARNER" && role !== "TEACHER") done("error", "Choose Learner or Teacher.");
  const target = Number.isInteger(id) ? await prisma.learner.findUnique({ where: { id } }) : null;
  if (!target) done("error", "That account no longer exists.");
  if (target.id === me.id) done("error", "You cannot change your own role.");
  if (target.role === "ADMIN") done("error", "The Admin's role cannot be changed here.");
  await prisma.learner.update({ where: { id: target.id }, data: { role } });
  done("ok", `${target.name} is now a ${role === "TEACHER" ? "Teacher" : "Learner"}.`);
}

// Saves one row of the entitlements table: a role's five switches for a resource.
export async function saveEntitlement(formData: FormData) {
  const me = await requireLearner();
  if (!(await can(me, "entitlement", "update"))) done("error", "Your role does not allow changing entitlements.");
  const role = formData.get("role");
  const resource = String(formData.get("resource"));
  if (role !== "LEARNER" && role !== "TEACHER") done("error", "Only the Teacher and Learner rows can be changed.");
  if (!RESOURCES.some((r) => r.id === resource)) done("error", "Unknown resource.");
  const switches = {
    canCreate: false,
    canRead: false,
    canUpdate: false,
    canDelete: false,
    canAssign: false,
  };
  for (const action of ACTIONS) switches[COLUMN[action]] = formData.get(action) === "on";
  await prisma.entitlement.upsert({
    where: { role_resource: { role, resource } },
    update: switches,
    create: { role, resource, ...switches },
  });
  done("ok", "Entitlements saved.");
}
