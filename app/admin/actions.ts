"use server";

import { redirect } from "next/navigation";
import { prisma, system } from "@/lib/db";
import { MIN_PASSWORD, hashPassword, requireLearner } from "@/lib/auth";
import { ACTIONS, COLUMN, RESOURCES, ROLES, aRole, asRole, can, givableRoles, type Role } from "@/lib/entitlements";
import { assignableCourses, manages } from "./manage";


// Returns to a page with a message shown at the top.
const TABLE = "/admin/entitlements";
const NOT_GIVABLE = (me: { role: unknown }) =>
  me.role === "ADMIN" ? "Choose a role for the account." : "Choose Teacher or Student. Only the Admin gives the Department Chair, Dean and President roles.";
function done(kind: "ok" | "error", message: string, path = "/admin/users"): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

// The course ids ticked on a form, kept only if this person may hand them out.
async function tickedCourses(me: { id: number; role: unknown }, formData: FormData) {
  const allowed = (await assignableCourses(me)).map((c) => c.id);
  const ticked = formData.getAll("course").map(Number);
  return { allowed, chosen: allowed.filter((id) => ticked.includes(id)) };
}

// Creates a Teacher or Student account with a starting password and its courses.
export async function createAccount(formData: FormData) {
  const me = await requireLearner();
  if (!(await can(me, "user", "create"))) done("error", "Your role does not allow creating accounts.");
  const name = text(formData.get("name"), 120);
  const email = text(formData.get("email"), 200).toLowerCase();
  const password = String(formData.get("password") ?? "");
  const picked = formData.get("role");
  if (!name || !email.includes("@")) done("error", "Enter a name and a valid email address.");
  if (password.length < MIN_PASSWORD) done("error", `The password needs at least ${MIN_PASSWORD} characters.`);
  const role = asRole(picked);
  if (!givableRoles(me).includes(role) || role !== picked) done("error", NOT_GIVABLE(me));
  // An email address names one account on the whole site, so the check looks across organizations.
  if (await system.learner.findUnique({ where: { email }, select: { id: true } })) done("error", "An account with that email already exists.");

  const { chosen } = await tickedCourses(me, formData);
  const account = await prisma.learner.create({
    data: {
      name,
      email,
      role,
      passwordHash: await hashPassword(password),
      mustChangePassword: true, // they choose their own at first sign-in
      createdById: me.id,
      organizationId: me.organizationId,
    },
  });
  if (chosen.length > 0) {
    await prisma.enrollment.createMany({
      data: chosen.map((courseId) => ({ learnerId: account.id, courseId })),
      skipDuplicates: true,
    });
  }
  done(
    "ok",
    `Created ${name} as ${aRole(role)} with ${chosen.length} ${
      chosen.length === 1 ? "course" : "courses"
    }. Give them their email and starting password; they will be asked to choose their own at first sign-in.`
  );
}

// The account being changed, checked against what the signed-in person manages.
async function target(formData: FormData) {
  const me = await requireLearner();
  const id = Number(formData.get("learnerId"));
  const account = Number.isInteger(id) ? await prisma.learner.findUnique({ where: { id } }) : null;
  if (!account) done("error", "That account no longer exists.");
  if (!manages(me, account)) done("error", "You do not manage that account.");
  return { me, account, path: `/admin/users/${account.id}` };
}

// Saves an account's role and which courses it may open.
export async function saveAccount(formData: FormData) {
  const { me, account, path } = await target(formData);
  if (!(await can(me, "user", "assign"))) done("error", "Your role does not allow assigning roles or courses.", path);
  const picked = formData.get("role");
  const role = asRole(picked);
  if (!givableRoles(me).includes(role) || role !== picked) done("error", NOT_GIVABLE(me), path);
  // Someone who stops being a chair, dean or president leaves the posts that role held.
  const leaving = account.role !== role;
  const posts = leaving
    ? await Promise.all([
        account.role === "CHAIR" ? prisma.department.count({ where: { headId: account.id } }) : 0,
        account.role === "DEAN" ? prisma.college.count({ where: { deanId: account.id } }) : 0,
        account.role === "PRESIDENT" ? prisma.university.count({ where: { presidentId: account.id } }) : 0,
      ])
    : [0, 0, 0];

  // Only the courses this person may hand out are changed; any others the account has are left alone.
  const { allowed, chosen } = await tickedCourses(me, formData);
  const dropped = allowed.filter((id) => !chosen.includes(id));
  await prisma.$transaction([
    prisma.learner.update({ where: { id: account.id }, data: { role } }),
    ...(posts[0] ? [prisma.department.updateMany({ where: { headId: account.id }, data: { headId: null } })] : []),
    ...(posts[1] ? [prisma.college.updateMany({ where: { deanId: account.id }, data: { deanId: null } })] : []),
    ...(posts[2] ? [prisma.university.updateMany({ where: { presidentId: account.id }, data: { presidentId: null } })] : []),
    prisma.enrollment.deleteMany({ where: { learnerId: account.id, courseId: { in: dropped } } }),
    prisma.enrollment.createMany({
      data: chosen.map((courseId) => ({ learnerId: account.id, courseId })),
      skipDuplicates: true,
    }),
  ]);
  const left = [
    posts[0] ? `chair of ${posts[0]} ${posts[0] === 1 ? "department" : "departments"}` : "",
    posts[1] ? `dean of ${posts[1]} ${posts[1] === 1 ? "college" : "colleges"}` : "",
    posts[2] ? `president of ${posts[2]} ${posts[2] === 1 ? "university" : "universities"}` : "",
  ].filter(Boolean);
  done("ok", `Saved. ${account.name} is ${aRole(role)}${left.length ? ` and is no longer ${left.join(", ")}` : ""}.`, path);
}

// Sets a new password and signs the account out everywhere.
export async function resetPassword(formData: FormData) {
  const { me, account, path } = await target(formData);
  if (!(await can(me, "user", "update"))) done("error", "Your role does not allow resetting passwords.", path);
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) done("error", `The password needs at least ${MIN_PASSWORD} characters.`, path);
  await prisma.$transaction([
    prisma.learner.update({
      where: { id: account.id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: true },
    }),
    prisma.session.deleteMany({ where: { learnerId: account.id } }),
  ]);
  done("ok", `Password reset for ${account.name}. Give them the new one; they will be asked to choose their own.`, path);
}

// Saves one row of the entitlements table: a role's five switches for a resource.
export async function saveEntitlement(formData: FormData) {
  const me = await requireLearner();
  if (!(await can(me, "entitlement", "update"))) done("error", "Your role does not allow changing entitlements.", TABLE);
  // One table serves every organization, so only the organization that runs the site changes it.
  if (!me.organization.isHome) done("error", "The entitlements table is shared by every organization and is set by the platform's Admin.", TABLE);
  const picked = formData.get("role");
  const resource = String(formData.get("resource"));
  if (!ROLES.includes(picked as Role) || picked === "ADMIN") done("error", "The Admin's rows cannot be changed.", TABLE);
  const role = picked as Role;
  if (!RESOURCES.some((r) => r.id === resource)) done("error", "Unknown resource.", TABLE);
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
  done("ok", "Entitlements saved.", TABLE);
}
