"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { setUpColleges } from "@/lib/colleges";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

function done(path: string, kind: "ok" | "error", message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

// The signed-in person, checked against what their role allows on colleges.
async function allowed(action: Action, path = "/colleges") {
  const me = await requireLearner();
  if (!(await can(me, "college", action))) done(path, "error", "Your role does not allow that.");
  return me;
}

async function college(formData: FormData) {
  const id = Number(formData.get("collegeId"));
  const found = Number.isInteger(id) ? await prisma.college.findUnique({ where: { id } }) : null;
  if (!found) redirect("/colleges");
  return found;
}

// Creates the suggested colleges and places the departments that have none.
export async function setUpSuggestedColleges() {
  await allowed("create");
  const me = await allowed("assign");
  const { created, placed, left } = await setUpColleges(me.organizationId);
  done(
    "/colleges",
    "ok",
    `Created ${created} ${created === 1 ? "college" : "colleges"} and placed ${placed} ${placed === 1 ? "department" : "departments"}.` +
      (left > 0 ? ` ${left} ${left === 1 ? "department is" : "departments are"} not in the suggested list; place ${left === 1 ? "it" : "them"} by hand.` : "")
  );
}

export async function createCollege(formData: FormData) {
  const me = await allowed("create");
  const name = text(formData.get("name"), 80);
  if (!name) done("/colleges", "error", "Give the college a name.");
  if (await prisma.college.findFirst({ where: { name } })) done("/colleges", "error", "A college with that name already exists.");
  const made = await prisma.college.create({ data: { name, organizationId: me.organizationId } });
  done(`/colleges/${made.id}`, "ok", "College created. Choose its departments below.");
}

// Renames a college and names its dean. The dean is a Dean account, who may then
// view every department and classroom of the college.
export async function updateCollege(formData: FormData) {
  const c = await college(formData);
  const path = `/colleges/${c.id}`;
  await allowed("update", path);
  const name = text(formData.get("name"), 80);
  if (!name) done(path, "error", "Give the college a name.");
  const clash = await prisma.college.findFirst({ where: { name } });
  if (clash && clash.id !== c.id) done(path, "error", "A college with that name already exists.");
  const raw = String(formData.get("deanId") ?? "");
  let deanId: number | null = null;
  if (raw !== "") {
    const dean = await prisma.learner.findUnique({ where: { id: Number(raw) || 0 }, select: { id: true, role: true } });
    // Only an account the Admin has made a Dean may be named. Whoever already holds the post may stay.
    if (!dean || (dean.role !== "DEAN" && dean.id !== c.deanId)) done(path, "error", "The dean of a college must be a Dean account. The Admin sets that role under Accounts.");
    deanId = dean.id;
  }
  await prisma.college.update({ where: { id: c.id }, data: { name, deanId } });
  done(path, "ok", "College saved.");
}

// Sets which departments belong to the college: ticked departments move in (from
// another college if need be) and its unticked departments are left without one.
export async function assignDepartments(formData: FormData) {
  const c = await college(formData);
  const path = `/colleges/${c.id}`;
  await allowed("assign", path);
  const ticked = formData.getAll("department").map(Number).filter(Number.isInteger);
  const [moved, released] = await prisma.$transaction([
    prisma.department.updateMany({ where: { id: { in: ticked }, NOT: { collegeId: c.id } }, data: { collegeId: c.id } }),
    prisma.department.updateMany({ where: { collegeId: c.id, id: { notIn: ticked } }, data: { collegeId: null } }),
  ]);
  done(path, "ok", `Departments saved: ${moved.count} added, ${released.count} removed.`);
}

// Deletes a college. Its departments, courses and classrooms stay; the departments are left without a college.
export async function deleteCollege(formData: FormData) {
  const c = await college(formData);
  const path = `/colleges/${c.id}`;
  await allowed("delete", path);
  if (formData.get("confirm") !== "on") done(path, "error", "Tick the box to confirm before deleting.");
  await prisma.college.delete({ where: { id: c.id } });
  done("/colleges", "ok", `Deleted "${c.name}". Its departments now have no college.`);
}

// Places a college in a university, or takes it out of one, from the college's own page.
export async function placeCollege(formData: FormData) {
  const c = await college(formData);
  const path = `/colleges/${c.id}`;
  const me = await requireLearner();
  if (!(await can(me, "university", "assign"))) done(path, "error", "Your role does not allow moving colleges between universities.");
  const raw = String(formData.get("universityId") ?? "");
  const university = raw === "" ? null : await prisma.university.findUnique({ where: { id: Number(raw) || 0 }, select: { id: true, name: true } });
  if (raw !== "" && !university) done(path, "error", "Choose a university from the list.");
  await prisma.college.update({ where: { id: c.id }, data: { universityId: university?.id ?? null } });
  done(path, "ok", university ? `${c.name} is now in ${university.name}.` : `${c.name} is no longer in a university.`);
}
