"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { MAX_STATEMENTS } from "@/lib/syllabus";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

function done(path: string, kind: "ok" | "error", message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

// The signed-in person, checked against what their role allows on universities.
async function allowed(action: Action, path = "/universities") {
  const me = await requireLearner();
  if (!(await can(me, "university", action))) done(path, "error", "Your role does not allow that.");
  return me;
}

async function university(formData: FormData) {
  const id = Number(formData.get("universityId"));
  const found = Number.isInteger(id) ? await prisma.university.findUnique({ where: { id } }) : null;
  if (!found) redirect("/universities");
  return found;
}

// Creates a university. With "place" ticked, every college that has no university yet joins it.
export async function createUniversity(formData: FormData) {
  const me = await allowed("create");
  const name = text(formData.get("name"), 80);
  if (!name) done("/universities", "error", "Give the university a name.");
  if (await prisma.university.findFirst({ where: { name } })) done("/universities", "error", "A university with that name already exists.");
  const made = await prisma.university.create({ data: { name, organizationId: me.organizationId } });
  let placed = 0;
  if (formData.get("place") === "on" && (await can(me, "university", "assign")))
    placed = (await prisma.college.updateMany({ where: { universityId: null }, data: { universityId: made.id } })).count;
  done(
    `/universities/${made.id}`,
    "ok",
    placed > 0
      ? `University created with ${placed} ${placed === 1 ? "college" : "colleges"}. Change its colleges below.`
      : "University created. Choose its colleges below."
  );
}

// Renames a university and names its president. The president is a Teacher, who
// may then view every college, department and classroom of the university.
export async function updateUniversity(formData: FormData) {
  const u = await university(formData);
  const path = `/universities/${u.id}`;
  await allowed("update", path);
  const name = text(formData.get("name"), 80);
  if (!name) done(path, "error", "Give the university a name.");
  const clash = await prisma.university.findFirst({ where: { name } });
  if (clash && clash.id !== u.id) done(path, "error", "A university with that name already exists.");
  const raw = String(formData.get("presidentId") ?? "");
  let presidentId: number | null = null;
  if (raw !== "") {
    const person = await prisma.learner.findUnique({ where: { id: Number(raw) || 0 }, select: { id: true, role: true } });
    // Only an account the Admin has made a President may be named. Whoever already holds the post may stay.
    if (!person || (person.role !== "PRESIDENT" && person.id !== u.presidentId)) done(path, "error", "The president of a university must be a President account. The Admin sets that role under Accounts.");
    presidentId = person.id;
  }
  await prisma.university.update({ where: { id: u.id }, data: { name, presidentId } });
  done(path, "ok", "University saved.");
}

// Saves the statements every syllabus in the university carries, such as
// academic integrity and accommodations. Written once here, shown on each syllabus.
export async function saveStatements(formData: FormData) {
  const u = await university(formData);
  const path = `/universities/${u.id}`;
  await allowed("update", path);
  const syllabusStatements = String(formData.get("syllabusStatements") ?? "").replace(/\r\n/g, "\n").trim().slice(0, MAX_STATEMENTS);
  await prisma.university.update({ where: { id: u.id }, data: { syllabusStatements } });
  done(path, "ok", syllabusStatements ? "Syllabus statements saved. Every syllabus in this university now shows them." : "Syllabus statements cleared.");
}

// Sets which colleges belong to the university: ticked colleges move in (from
// another university if need be) and its unticked colleges are left without one.
export async function assignColleges(formData: FormData) {
  const u = await university(formData);
  const path = `/universities/${u.id}`;
  await allowed("assign", path);
  const ticked = formData.getAll("college").map(Number).filter(Number.isInteger);
  const [moved, released] = await prisma.$transaction([
    prisma.college.updateMany({ where: { id: { in: ticked }, NOT: { universityId: u.id } }, data: { universityId: u.id } }),
    prisma.college.updateMany({ where: { universityId: u.id, id: { notIn: ticked } }, data: { universityId: null } }),
  ]);
  done(path, "ok", `Colleges saved: ${moved.count} added, ${released.count} removed.`);
}

// Deletes a university. Its colleges and everything under them stay; the colleges are left without a university.
export async function deleteUniversity(formData: FormData) {
  const u = await university(formData);
  const path = `/universities/${u.id}`;
  await allowed("delete", path);
  if (formData.get("confirm") !== "on") done(path, "error", "Tick the box to confirm before deleting.");
  await prisma.university.delete({ where: { id: u.id } });
  done("/universities", "ok", `Deleted "${u.name}". Its colleges now have no university.`);
}
