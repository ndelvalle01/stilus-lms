import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import {
  ACTIONS,
  ACTION_LABEL,
  RESOURCES,
  ROLE_LABEL,
  asRole,
  can,
  entitlementsFor,
  type Role,
} from "@/lib/entitlements";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { createAccount, saveEntitlement } from "./actions";
import { assignableCourses, manages } from "./manage";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };
const HOME = [{ label: "⌂ Course Library", href: "/" }];
const CRUMBS = [{ label: "StaxLib LMS", href: "/" }];
const TABLE_ROLES: Role[] = ["ADMIN", "TEACHER", "LEARNER"];

async function Admin({ searchParams }: Props) {
  const me = await requireLearner();
  const [seeUsers, addUsers, seeTable, editTable] = await Promise.all([
    can(me, "user", "read"),
    can(me, "user", "create"),
    can(me, "entitlement", "read"),
    can(me, "entitlement", "update"),
  ]);
  if (!me || (!seeUsers && !seeTable)) {
    return (
      <>
        <Banner crumbs={CRUMBS} title="Users and entitlements" tabs={HOME} bar="ui-accent-bar" />
        <div className="mx-auto w-full max-w-6xl px-6 py-8">
          <p className="ui-card max-w-md p-6">This page is for teachers and the Admin.</p>
        </div>
      </>
    );
  }
  const { ok, error } = await searchParams;
  // The Admin sees every account; a Teacher sees their own and the ones they created.
  const users = seeUsers
    ? await prisma.learner.findMany({
        where: me.role === "ADMIN" ? {} : { OR: [{ id: me.id }, { createdById: me.id }] },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          createdById: true,
          createdBy: { select: { name: true } },
          _count: { select: { enrollments: true } },
        },
      })
    : [];
  const courses = addUsers ? await assignableCourses(me) : [];
  const table = seeTable
    ? await Promise.all(TABLE_ROLES.map(async (role) => ({ role, rows: await entitlementsFor(role) })))
    : [];

  return (
    <>
      <Banner
        crumbs={CRUMBS}
        title="Users and entitlements"
        subtitle="Create accounts, assign their role and courses, and set what each role may do."
        tabs={HOME}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-8 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {seeTable && (
          <section aria-labelledby="ent-heading" className="ui-card p-6">
            <h2 id="ent-heading" className="text-xl font-bold">Entitlements</h2>
            <p className="mt-1 text-sm text-muted">
              One row per role and resource. The Admin row is fixed at full control.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Role</th>
                    <th scope="col">Resource</th>
                    {ACTIONS.map((a) => (
                      <th key={a} scope="col" className="text-center">{ACTION_LABEL[a]}</th>
                    ))}
                    <th scope="col"><span className="sr-only">Save</span></th>
                  </tr>
                </thead>
                <tbody>
                  {table.flatMap(({ role, rows }) =>
                    RESOURCES.map((r) => {
                      const locked = role === "ADMIN" || !editTable;
                      const formId = `ent-${role}-${r.id}`;
                      return (
                        <tr key={formId}>
                          <th scope="row">{ROLE_LABEL[role]}</th>
                          <td>
                            <span className="font-semibold">{r.label}</span>
                            <span className="block text-xs text-muted">{r.note}</span>
                          </td>
                          {ACTIONS.map((a) => (
                            <td key={a} className="text-center">
                              <input
                                form={formId}
                                type="checkbox"
                                name={a}
                                defaultChecked={rows[r.id][a]}
                                disabled={locked}
                                aria-label={`${ROLE_LABEL[role]} may ${ACTION_LABEL[a].toLowerCase()} ${r.label.toLowerCase()}`}
                              />
                            </td>
                          ))}
                          <td className="text-right">
                            {locked ? (
                              <span className="whitespace-nowrap text-xs text-muted">{role === "ADMIN" ? "Full control" : "Read only"}</span>
                            ) : (
                              <form id={formId} action={saveEntitlement}>
                                <input type="hidden" name="role" value={role} />
                                <input type="hidden" name="resource" value={r.id} />
                                <button className="ui-tool">Save</button>
                              </form>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {addUsers && (
          <section aria-labelledby="new-heading" className="ui-card p-6">
            <h2 id="new-heading" className="text-xl font-bold">Create an account</h2>
            <p className="mt-1 text-sm text-muted">
              The person signs in with this email and starting password. The site sends no email, so pass
              the details on yourself.
            </p>
            <form action={createAccount} className="mt-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-sm">
                  <span className="ui-label">Name</span>
                  <input name="name" required maxLength={120} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Email</span>
                  <input name="email" type="email" required maxLength={200} className="ui-input mt-1" autoComplete="off" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Starting password</span>
                  <input name="password" type="text" required minLength={8} className="ui-input mt-1" autoComplete="off" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Role</span>
                  <select name="role" defaultValue="LEARNER" className="ui-input mt-1">
                    <option value="LEARNER">Student</option>
                    <option value="TEACHER">Teacher</option>
                  </select>
                </label>
              </div>
              <fieldset className="mt-4">
                <legend className="ui-label">Courses to assign ({courses.length} available to you)</legend>
                {courses.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">
                    No courses are assigned to you, so the account will start with none.
                  </p>
                ) : (
                  <div className="ui-checks mt-2">
                    {courses.map((c) => (
                      <label key={c.id}>
                        <input type="checkbox" name="course" value={c.id} />
                        <span>{c.title}</span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
              <button className="ui-btn mt-4">Create account</button>
            </form>
          </section>
        )}

        {seeUsers && (
          <section aria-labelledby="users-heading" className="ui-card p-6">
            <h2 id="users-heading" className="text-xl font-bold">Accounts</h2>
            <p className="mt-1 text-sm text-muted">
              {users.length} {users.length === 1 ? "account" : "accounts"}
              {me.role === "ADMIN"
                ? ". There is one Admin; that role is set with scripts/make-admin.ts, not here."
                : ": yours and the ones you created."}
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col" className="text-right">Courses</th>
                    <th scope="col">Created</th>
                    <th scope="col"><span className="sr-only">Manage</span></th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const role = asRole(u.role);
                    return (
                      <tr key={u.id}>
                        <th scope="row">{u.name}</th>
                        <td>{u.email}</td>
                        <td>
                          <span className={`ui-role ui-role-${role.toLowerCase()}`}>
                            {ROLE_LABEL[role]}
                            {u.id === me.id ? " (you)" : ""}
                          </span>
                        </td>
                        <td className="text-right tabular-nums">{role === "ADMIN" ? "All" : u._count.enrollments}</td>
                        <td>
                          {u.createdAt.toISOString().slice(0, 10)}
                          {u.createdBy ? ` by ${u.createdBy.name}` : ""}
                        </td>
                        <td className="text-right">
                          {manages(me, u) && (
                            <a className="ui-tool" href={`/admin/users/${u.id}`}>Manage</a>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </>
  );
}

export default function AdminPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Admin {...props} />
    </Suspense>
  );
}
