import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { courseIdsFor } from "@/lib/access";

// Who may see reports: anyone whose role has Read on "Reports", for the courses
// they can open. The Admin reports on every course; a Teacher on their own.
// Returns the signed-in person and their course ids (null means every course).
export async function reportViewer() {
  const me = await requireLearner();
  if (!(await can(me, "report", "read"))) notFound();
  return { me, courseIds: await courseIdsFor(me) };
}

export const covers = (courseIds: number[] | null, courseId: number) =>
  courseIds === null || courseIds.includes(courseId);

export const percent = (n: number | null) => (n === null ? "—" : `${Math.round(n)}%`);
export const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");
