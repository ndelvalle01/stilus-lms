import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { pinnedTenant, type Tenant } from "./tenant";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

// The database with no organization filter. Only for code that must work
// across organizations: signing in, command-line scripts and running the
// platform. Everything else uses `prisma` below.
export const system = new PrismaClient({ adapter });

// ---------------------------------------------------------------------------
// Keeping organizations apart.
//
// `prisma` is the same database seen as one organization. Every query on a
// table that holds an organization's own rows is narrowed to the organization
// of the person signed in, here, in one place, so that a page cannot forget.
// Books, lessons and the supplied lesson plans are shared and are not narrowed.
//
// A query only narrows the table it is asked of. Rows reached through a shared
// table (a course's classrooms, a chapter's exams) are narrowed where the
// query is written; `inMyOrg` and `examsForMe` in lib/org.ts are for that.
// ---------------------------------------------------------------------------

type Where = Record<string, unknown>;
type Rule =
  | { kind: "own"; parents: string[] } // has an organizationId column; `parents` are its relations to rows it points at
  | { kind: "shared"; parents: string[] } // organizationId may be null: such rows belong to every organization
  // Reached through a parent row. `check` names the parents a new row hangs off;
  // `part` marks a parent the new row becomes part of (a question of an exam),
  // which must then be one this organization may change, not merely read.
  | { kind: "via"; path: string[]; shared?: boolean; check: { field: string; relation: string; model: string; part?: boolean }[] };

// One rule for every table that holds an organization's rows. A table not
// listed here is shared by all organizations.
export const RULES: Record<string, Rule> = {
  Learner: { kind: "own", parents: ["createdBy"] },
  Classroom: { kind: "own", parents: ["course", "teacher", "closedBy"] },
  Department: { kind: "own", parents: ["head", "college"] },
  College: { kind: "own", parents: ["dean", "university"] },
  University: { kind: "own", parents: ["president"] },
  LessonReference: { kind: "own", parents: ["lesson", "createdBy"] },
  DepartmentCourse: { kind: "own", parents: ["department", "course"] },
  Assessment: { kind: "shared", parents: ["module", "lesson", "author", "verifiedBy"] },
  Question: { kind: "via", path: ["assessment"], shared: true, check: [{ field: "assessmentId", relation: "assessment", model: "Assessment", part: true }] },
  Choice: { kind: "via", path: ["question", "assessment"], shared: true, check: [{ field: "questionId", relation: "question", model: "Question", part: true }] },
  Session: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  Enrollment: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  Attempt: {
    kind: "via",
    path: ["learner"],
    check: [
      { field: "learnerId", relation: "learner", model: "Learner" },
      { field: "assessmentId", relation: "assessment", model: "Assessment" },
    ],
  },
  Response: { kind: "via", path: ["attempt", "learner"], check: [{ field: "attemptId", relation: "attempt", model: "Attempt" }] },
  LessonProgress: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  ExerciseResult: {
    kind: "via",
    path: ["learner"],
    check: [
      { field: "learnerId", relation: "learner", model: "Learner" },
      { field: "assessmentId", relation: "assessment", model: "Assessment" },
    ],
  },
  LessonVisit: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  Highlight: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  Bookmark: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  PageNote: { kind: "via", path: ["learner"], check: [{ field: "learnerId", relation: "learner", model: "Learner" }] },
  ClassroomStudent: {
    kind: "via",
    path: ["classroom"],
    check: [
      { field: "classroomId", relation: "classroom", model: "Classroom" },
      { field: "learnerId", relation: "learner", model: "Learner" },
    ],
  },
  ClassroomExamWeight: {
    kind: "via",
    path: ["classroom"],
    check: [
      { field: "classroomId", relation: "classroom", model: "Classroom" },
      { field: "assessmentId", relation: "assessment", model: "Assessment" },
    ],
  },
  Assignment: { kind: "via", path: ["classroom"], check: [{ field: "classroomId", relation: "classroom", model: "Classroom" }] },
  AssignmentWork: {
    kind: "via",
    path: ["assignment", "classroom"],
    check: [
      { field: "assignmentId", relation: "assignment", model: "Assignment" },
      { field: "learnerId", relation: "learner", model: "Learner" },
    ],
  },
  RubricCriterion: {
    kind: "via",
    path: ["assignment", "classroom"],
    check: [{ field: "assignmentId", relation: "assignment", model: "Assignment" }],
  },
  RubricLevel: {
    kind: "via",
    path: ["criterion", "assignment", "classroom"],
    check: [{ field: "criterionId", relation: "criterion", model: "RubricCriterion" }],
  },
  RubricScore: {
    kind: "via",
    path: ["work", "assignment", "classroom"],
    check: [
      { field: "workId", relation: "work", model: "AssignmentWork" },
      { field: "criterionId", relation: "criterion", model: "RubricCriterion" },
      { field: "levelId", relation: "level", model: "RubricLevel" },
    ],
  },
  Syllabus: { kind: "via", path: ["classroom"], check: [{ field: "classroomId", relation: "classroom", model: "Classroom" }] },
  Announcement: { kind: "via", path: ["classroom"], check: [{ field: "classroomId", relation: "classroom", model: "Classroom" }] },
  ForumThread: { kind: "via", path: ["classroom"], check: [{ field: "classroomId", relation: "classroom", model: "Classroom" }] },
  ForumPost: { kind: "via", path: ["thread", "classroom"], check: [{ field: "threadId", relation: "thread", model: "ForumThread" }] },
  ForumVisit: {
    kind: "via",
    path: ["classroom"],
    check: [
      { field: "classroomId", relation: "classroom", model: "Classroom" },
      { field: "learnerId", relation: "learner", model: "Learner" },
    ],
  },
};

// Tables every organization shares. Naming them means a table added to the
// schema later must be put on one list or the other: see scripts/check-tenancy.ts.
export const SHARED_TABLES = ["Course", "Module", "Lesson", "LessonPlan", "Entitlement", "SignInAttempt"];

const NOBODY = -1; // an organization id no row has

// ---------------------------------------------------------------------------
// Courses under a non-commercial licence.
//
// Some books may not be used commercially. Such a course is marked
// `nonCommercial`, and it, its chapters, lessons, plans and exams are hidden
// from every organization that has not been cleared to use such books, along
// with that organization's own records for the course. Each entry is the path
// from the table to its course.
// ---------------------------------------------------------------------------
const LESSON = ["lesson", "module", "course"];
const EXAM = ["assessment", "module", "course"];
const ROOM = ["classroom", "course"];
export const LICENSED: Record<string, string[]> = {
  Course: [],
  Module: ["course"],
  Lesson: ["module", "course"],
  LessonPlan: ["course"],
  Assessment: ["module", "course"],
  Question: EXAM,
  Choice: ["question", ...EXAM],
  // An organization's own rows that exist only because of such a course. They
  // are kept, and are seen again if the organization is cleared later.
  Enrollment: ["course"],
  DepartmentCourse: ["course"],
  Attempt: EXAM,
  Response: ["attempt", ...EXAM],
  ExerciseResult: EXAM,
  LessonProgress: LESSON,
  LessonVisit: LESSON,
  Highlight: LESSON,
  Bookmark: LESSON,
  PageNote: LESSON,
  LessonReference: LESSON,
  Classroom: ["course"],
  ClassroomStudent: ROOM,
  ClassroomExamWeight: ROOM,
  Assignment: ROOM,
  AssignmentWork: ["assignment", ...ROOM],
  RubricCriterion: ["assignment", ...ROOM],
  RubricLevel: ["criterion", "assignment", ...ROOM],
  RubricScore: ["work", "assignment", ...ROOM],
  Syllabus: ROOM,
  Announcement: ROOM,
  ForumThread: ROOM,
  ForumPost: ["thread", ...ROOM],
  ForumVisit: ROOM,
};

const mayUseNonCommercial = (tenant: Tenant) => tenant.kind === "system" || (tenant.kind === "org" && tenant.nonCommercial === true);

function licence(model: string, tenant: Tenant): Where | null {
  const path = LICENSED[model];
  if (!path || mayUseNonCommercial(tenant)) return null;
  return path.reduceRight<Where>((inner, relation) => ({ [relation]: inner }), { nonCommercial: false });
}

// The filter that keeps a table's rows to one organization. `write` is for
// changing or deleting: a supplied (shared) exam may be read by anyone but is
// changed only by the home organization.
function scope(model: string, tenant: Tenant, write: boolean): Where | null {
  if (tenant.kind === "system") return null;
  if (model === "Organization") return { id: tenant.kind === "org" ? tenant.id : NOBODY };
  const rule = RULES[model];
  if (!rule) return null;
  const org = tenant.kind === "org" ? tenant.id : NOBODY;
  const home = tenant.kind === "org" && tenant.home;
  const column = (shared: boolean): Where =>
    shared && (!write || home) ? { OR: [{ organizationId: null }, { organizationId: org }] } : { organizationId: org };
  if (rule.kind === "own") return column(false);
  if (rule.kind === "shared") return column(true);
  return rule.path.reduceRight<Where>((inner, relation) => ({ [relation]: inner }), column(rule.shared === true));
}

const lower = (model: string) => model[0].toLowerCase() + model.slice(1);
const list = (value: unknown): unknown[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

const UNIQUE = new Set(["findUnique", "findUniqueOrThrow", "update", "delete", "upsert"]);
const FILTERED = new Set(["findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy", "updateMany", "updateManyAndReturn", "deleteMany"]);
const WRITES = new Set(["update", "updateMany", "updateManyAndReturn", "delete", "deleteMany", "upsert"]);
const CREATES = new Set(["create", "createMany", "createManyAndReturn", "upsert"]);

class TenancyError extends Error {}

// A new row of an "own" or "shared" table is stamped with the organization.
function stamp(model: string, rule: { parents: string[] }, data: Where, org: number): Where {
  const given = (data.organizationId ?? (data.organization as { connect?: { id?: number } } | undefined)?.connect?.id) as number | undefined;
  if (given !== undefined && given !== null) {
    if (given !== org) throw new TenancyError(`${model}: a row cannot be created for another organization.`);
    return data;
  }
  // Prisma takes a new row's links either as ids or as relations, never both.
  const byRelation = rule.parents.some((parent) => typeof data[parent] === "object" && data[parent] !== null);
  return byRelation ? { ...data, organization: { connect: { id: org } } } : { ...data, organizationId: org };
}

// Inside the web server the tenant comes from the session cookie, read by
// lib/request-tenant.ts. That file is loaded only there, so a command-line
// script never loads the web framework and runs as "system".
let requestTenant: (() => Promise<Tenant>) | null = null;

export async function currentTenant(): Promise<Tenant> {
  const pinned = pinnedTenant();
  if (pinned) return pinned;
  if (!process.env.NEXT_RUNTIME) return { kind: "system" };
  requestTenant ??= (await import("./request-tenant")).findTenant;
  return requestTenant();
}

export const prisma = system.$extends({
  name: "tenancy",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const rule = RULES[model];
        if (!rule && model !== "Organization" && !LICENSED[model]) return query(args); // a table every organization shares
        const tenant = await currentTenant();
        if (tenant.kind === "system") return query(args);
        const next = { ...(args as Where) };

        if (model === "Organization" && (CREATES.has(operation) || WRITES.has(operation))) {
          throw new TenancyError("Organizations are changed only by the platform.");
        }

        if (CREATES.has(operation) && rule) {
          if (tenant.kind !== "org") throw new TenancyError(`${model}: sign in to add this.`);
          const key = operation === "upsert" ? "create" : "data";
          const rows = list(next[key]) as Where[];
          if (rule.kind === "via") {
            // A row that hangs off a classroom, a person or an exam: that parent must be ours.
            const checked = new Set<string>();
            for (const row of rows) {
              for (const parent of rule.check) {
                const id = (row[parent.field] ?? (row[parent.relation] as { connect?: { id?: number } } | undefined)?.connect?.id) as number | undefined;
                if (id === undefined || id === null) continue; // a nested create under a parent that was itself checked
                if (checked.has(`${parent.model}:${id}`)) continue;
                checked.add(`${parent.model}:${id}`);
                const found = await (system as unknown as Record<string, { findFirst(a: unknown): Promise<unknown> }>)[lower(parent.model)].findFirst({
                  where: { AND: [{ id }, scope(parent.model, tenant, parent.part === true) ?? {}] },
                  select: { id: true },
                });
                if (!found) throw new TenancyError(`${model}: its ${parent.relation} is not in this organization.`);
              }
            }
          } else {
            const stamped = rows.map((row) => stamp(model, rule, row, tenant.id));
            next[key] = Array.isArray(next[key]) ? stamped : stamped[0];
          }
        }

        const own = scope(model, tenant, WRITES.has(operation));
        const licensed = licence(model, tenant);
        const filter = own && licensed ? { AND: [own, licensed] } : (own ?? licensed);
        if (filter && UNIQUE.has(operation)) {
          const where = (next.where ?? {}) as Where;
          next.where = { ...where, AND: [...list(where.AND), filter] };
        } else if (filter && FILTERED.has(operation)) {
          next.where = next.where ? { AND: [next.where, filter] } : filter;
        }
        // With the organization filter added, the database no longer runs "save or
        // update" as one step, so two requests saving the same new row at the same
        // instant can both try to add it. The loser is tried again and updates the
        // row the winner added.
        if (operation === "upsert") {
          for (let attempt = 0; ; attempt++) {
            try {
              return await query(next);
            } catch (error) {
              if (attempt >= 2 || (error as { code?: string }).code !== "P2002") throw error;
            }
          }
        }
        return query(next);
      },
    },
  },
});
