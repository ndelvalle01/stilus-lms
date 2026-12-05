"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can, type Action } from "@/lib/entitlements";
import { setUpFromSubjects } from "@/lib/departments";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

function done(path: string, kind: "ok" | "error", message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

// The signed-in person, checked against what their role allows on departments.
async function allowed(action: Action, path = "/departments") {
  const me = await requireLearner();
  if (!(await can(me, "department", action))) done(path, "error", "Your role does not allow that.");
  return me;
}

async function department(formData: FormData) {
  const id = Number(formData.get("departmentId"));
  const found = Number.isInteger(id) ? await prisma.department.findUnique({ where: { id } }) : null;
  if (!found) redirect("/departments");
  return found;
}

// Creates a department for each Course Library subject and places the courses that have none.
export async function setUpDepartments() {
  await allowed("create");
  const me = await allowed("assign");
  const { created, placed, unknown } = await setUpFromSubjects(me.organizationId);
  done(
    "/departments",
    "ok",
    `Created ${created} ${created === 1 ? "department" : "departments"} and placed ${placed} ${placed === 1 ? "course" : "courses"}.` +
      (unknown > 0 ? ` ${unknown} ${unknown === 1 ? "course has" : "courses have"} no known subject; place them by hand.` : "")
  );
}

export async function createDepartment(formData: FormData) {
  const me = await allowed("create");
  const name = text(formData.get("name"), 80);
  if (!name) done("/departments", "error", "Give the department a name.");
  if (await prisma.department.findFirst({ where: { name } })) done("/departments", "error", "A department with that name already exists.");
  const made = await prisma.department.create({ data: { name, organizationId: me.organizationId } });
  done(`/departments/${made.id}`, "ok", "Department created. Choose its courses below.");
}

// Renames a department and names its chair. The chair is a Department Chair account, who may then
// view every classroom of the department.
export async function updateDepartment(formData: FormData) {
  const d = await department(formData);
  const path = `/departments/${d.id}`;
  await allowed("update", path);
  const name = text(formData.get("name"), 80);
  if (!name) done(path, "error", "Give the department a name.");
  const clash = await prisma.department.findFirst({ where: { name } });
  if (clash && clash.id !== d.id) done(path, "error", "A department with that name already exists.");
  const raw = String(formData.get("headId") ?? "");
  let headId: number | null = null;
  if (raw !== "") {
    const head = await prisma.learner.findUnique({ where: { id: Number(raw) || 0 }, select: { id: true, role: true } });
    // Only an account the Admin has made a Department Chair may be named. Whoever already holds the post may stay.
    if (!head || (head.role !== "CHAIR" && head.id !== d.headId)) done(path, "error", "The chair of a department must be a Department Chair account. The Admin sets that role under Accounts.");
    headId = head.id;
  }
  await prisma.department.update({ where: { id: d.id }, data: { name, headId } });
  done(path, "ok", "Department saved.");
}

// Sets which courses belong to the department: ticked courses move in (from
// another department if need be) and its unticked courses are left without one.
export async function assignCourses(formData: FormData) {
  const d = await department(formData);
  const path = `/departments/${d.id}`;
  await allowed("assign", path);
  const ticked = formData.getAll("course").map(Number).filter(Number.isInteger);
  const org = d.organizationId;
  const [had, real] = await Promise.all([
    prisma.departmentCourse.findMany({ where: { departmentId: d.id }, select: { courseId: true } }),
    prisma.course.findMany({ where: { id: { in: ticked } }, select: { id: true } }),
  ]);
  const before = new Set(had.map((row) => row.courseId));
  const wanted = real.map((c) => c.id);
  const adding = wanted.filter((courseId) => !before.has(courseId));
  // A course sits in one department of an organization at a time, so a ticked
  // course first leaves whichever of this organization's departments had it.
  const [, added, released] = await prisma.$transaction([
    prisma.departmentCourse.deleteMany({ where: { organizationId: org, courseId: { in: adding } } }),
    prisma.departmentCourse.createMany({ data: adding.map((courseId) => ({ departmentId: d.id, courseId, organizationId: org })) }),
    prisma.departmentCourse.deleteMany({ where: { departmentId: d.id, courseId: { notIn: wanted } } }),
  ]);
  done(path, "ok", `Courses saved: ${added.count} added, ${released.count} removed.`);
}

// Deletes a department. Its courses and their classrooms stay; the courses are left without a department.
export async function deleteDepartment(formData: FormData) {
  const d = await department(formData);
  const path = `/departments/${d.id}`;
  await allowed("delete", path);
  if (formData.get("confirm") !== "on") done(path, "error", "Tick the box to confirm before deleting.");
  await prisma.department.delete({ where: { id: d.id } });
  done("/departments", "ok", `Deleted "${d.name}". Its courses now have no department.`);
}

// Places a department in a college, or takes it out of one, from the department's own page.
export async function placeDepartment(formData: FormData) {
  const d = await department(formData);
  const path = `/departments/${d.id}`;
  const me = await requireLearner();
  if (!(await can(me, "college", "assign"))) done(path, "error", "Your role does not allow moving departments between colleges.");
  const raw = String(formData.get("collegeId") ?? "");
  const college = raw === "" ? null : await prisma.college.findUnique({ where: { id: Number(raw) || 0 }, select: { id: true, name: true } });
  if (raw !== "" && !college) done(path, "error", "Choose a college from the list.");
  await prisma.department.update({ where: { id: d.id }, data: { collegeId: college?.id ?? null } });
  done(path, "ok", college ? `${d.name} is now in ${college.name}.` : `${d.name} is no longer in a college.`);
}

// Places a classroom's course in a department, from the classroom's own page.
// A classroom has no department of its own: it follows its course, so every
// classroom of the course moves together.
export async function placeCourse(formData: FormData) {
  const id = Number(formData.get("classroomId"));
  const classroom = Number.isInteger(id)
    ? await prisma.classroom.findUnique({ where: { id }, select: { id: true, course: { select: { id: true, title: true } } } })
    : null;
  if (!classroom) redirect("/classrooms");
  const path = `/classrooms/${classroom.id}`;
  const me = await allowed("assign", path);
  const raw = String(formData.get("departmentId") ?? "");
  const dept = raw === "" ? null : await prisma.department.findUnique({ where: { id: Number(raw) || 0 }, select: { id: true, name: true } });
  if (raw !== "" && !dept) done(path, "error", "Choose a department from the list.");
  const org = me.organizationId;
  const courseId = classroom.course.id;
  await prisma.$transaction([
    prisma.departmentCourse.deleteMany({ where: { organizationId: org, courseId } }),
    ...(dept ? [prisma.departmentCourse.create({ data: { departmentId: dept.id, courseId, organizationId: org } })] : []),
  ]);
  done(path, "ok", dept ? `${classroom.course.title} and all its classrooms are now in ${dept.name}.` : `${classroom.course.title} is no longer in a department.`);
}
