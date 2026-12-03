import { prisma } from "./db";

// Who may do what. Each role has one row per resource in the Entitlement table,
// with five switches: Create, Read, Update, Delete, Assign (CRUDA).
// A role with no row for a resource gets the defaults below.

export const ROLES = ["ADMIN", "PRESIDENT", "DEAN", "CHAIR", "TEACHER", "LEARNER"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  PRESIDENT: "President",
  DEAN: "Dean",
  CHAIR: "Department Chair",
  TEACHER: "Teacher",
  LEARNER: "Student",
};

// The leadership roles. Only the Admin gives or takes away one of these. Each
// can do what a Teacher can, and is the only kind of account that may be named
// to the matching post: chair of a department, dean of a college, president of
// a university. What they see comes from the post, not from the role alone.
export const LEADERSHIP = ["CHAIR", "DEAN", "PRESIDENT"] as const;
export const isLeadership = (role: unknown): role is (typeof LEADERSHIP)[number] => LEADERSHIP.includes(role as "CHAIR");

// The roles a person may give to an account: the Admin any but Admin, anyone else Teacher or Student.
export const givableRoles = (me: { role: unknown }): Role[] =>
  me.role === "ADMIN" ? ["LEARNER", "TEACHER", "CHAIR", "DEAN", "PRESIDENT"] : ["LEARNER", "TEACHER"];

// "a Student", "a Department Chair"
export const aRole = (role: Role) => `${/^[AEIOU]/.test(ROLE_LABEL[role]) ? "an" : "a"} ${ROLE_LABEL[role]}`;

export const ACTIONS = ["create", "read", "update", "delete", "assign"] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_LABEL: Record<Action, string> = {
  create: "Create",
  read: "Read",
  update: "Update",
  delete: "Delete",
  assign: "Assign",
};

export const RESOURCES = [
  {
    id: "exam",
    label: "Exams and questions",
    note: "Build exams in the Exam Builder. Update includes verifying another teacher's exam; Assign publishes a verified exam to its course.",
  },
  {
    id: "user",
    label: "Accounts and course access",
    note: "Create adds Teacher or Student accounts. Read lists the accounts a person manages. Update resets a password. Assign sets an account's role and courses. Only the Admin gives the Department Chair, Dean and President roles.",
  },
  {
    id: "report",
    label: "Reports",
    note: "Read shows student progress and exam analysis for the person's courses. Update sets a course's pass mark.",
  },
  {
    id: "classroom",
    label: "Classrooms",
    note: "Create opens a classroom for a course. Read lists a person's classrooms. Read also covers its gradebook, charts, pacing and question analysis. Update changes its name, dates and exam weights and closes it. Delete removes an open classroom. Assign registers and removes students and imports a roster.",
  },
  {
    id: "department",
    label: "Departments",
    note: "Read shows every department's courses, classrooms and averages. Create adds a department. Update renames it and names its chair, who must be a Department Chair account. Delete removes it. Assign moves courses between departments. A department's chair always sees their own department.",
  },
  {
    id: "college",
    label: "Colleges",
    note: "Read shows every college's departments and averages. Create adds a college. Update renames it and names its dean, who must be a Dean account. Delete removes it. Assign moves departments between colleges. A college's dean always sees their own college.",
  },
  {
    id: "university",
    label: "Universities",
    note: "Read shows every university's colleges and averages. Create adds a university. Update renames it and names its president, who must be a President account. Delete removes it. Assign moves colleges between universities. A university's president always sees their own university.",
  },
  {
    id: "reference",
    label: "Lesson references",
    note: "Everyone in a course reads a lesson's reference page. Create adds a reference to a lesson in the person's courses. Update edits one. Delete removes one.",
  },
  { id: "entitlement", label: "Entitlements table", note: "See this table. Update changes it." },
] as const;
export type Resource = (typeof RESOURCES)[number]["id"];

export type Switches = Record<Action, boolean>;
const NONE: Switches = { create: false, read: false, update: false, delete: false, assign: false };
const FULL: Switches = { create: true, read: true, update: true, delete: true, assign: true };

// What a role may do when the table has no row for it.
const TEACHING: Partial<Record<Resource, Switches>> = {
  exam: FULL,
  user: { create: true, read: true, update: true, delete: false, assign: true },
  report: { create: false, read: true, update: true, delete: false, assign: false },
  classroom: FULL,
  reference: { create: true, read: true, update: true, delete: true, assign: false },
};
const DEFAULTS: Record<Role, Partial<Record<Resource, Switches>>> = {
  ADMIN: {}, // the Admin always has full control; see entitlementsFor
  // A chair, dean or president starts with what a Teacher may do.
  PRESIDENT: TEACHING,
  DEAN: TEACHING,
  CHAIR: TEACHING,
  TEACHER: TEACHING,
  LEARNER: {},
};

export const asRole = (value: unknown): Role => (ROLES.includes(value as Role) ? (value as Role) : "LEARNER");

// Every resource's switches for one role, as the table stands now.
export async function entitlementsFor(role: Role): Promise<Record<Resource, Switches>> {
  const all = {} as Record<Resource, Switches>;
  if (role === "ADMIN") {
    for (const r of RESOURCES) all[r.id] = FULL;
    return all;
  }
  const rows = await prisma.entitlement.findMany({ where: { role } });
  for (const r of RESOURCES) {
    const row = rows.find((x) => x.resource === r.id);
    all[r.id] = row
      ? {
          create: row.canCreate,
          read: row.canRead,
          update: row.canUpdate,
          delete: row.canDelete,
          assign: row.canAssign,
        }
      : (DEFAULTS[role][r.id] ?? NONE);
  }
  return all;
}

// May this person do this? Signed-out visitors may do nothing.
export async function can(person: { role: unknown } | null, resource: Resource, action: Action) {
  if (!person) return false;
  const role = asRole(person.role);
  if (role === "ADMIN") return true;
  return (await entitlementsFor(role))[resource][action];
}

// The table column behind each switch.
export const COLUMN: Record<Action, "canCreate" | "canRead" | "canUpdate" | "canDelete" | "canAssign"> = {
  create: "canCreate",
  read: "canRead",
  update: "canUpdate",
  delete: "canDelete",
  assign: "canAssign",
};
