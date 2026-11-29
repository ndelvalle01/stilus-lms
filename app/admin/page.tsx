import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { getCurrentLearner } from "@/lib/auth";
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
import { saveEntitlement, setRole } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };
const HOME = [{ label: "⌂ Course Library", href: "/" }];
const CRUMBS = [{ label: "StaxLib LMS", href: "/" }];
const TABLE_ROLES: Role[] = ["ADMIN", "TEACHER", "LEARNER"];

async function Admin({ searchParams }: Props) {
  const me = await getCurrentLearner();
  const [seeUsers, assignRoles, seeTable, editTable] = await Promise.all([
    can(me, "user", "read"),
    can(me, "user", "assign"),
    can(me, "entitlement", "read"),
    can(me, "entitlement", "update"),
  ]);
  if (!me || (!seeUsers && !seeTable)) {
    return (
      <>
        <Banner crumbs={CRUMBS} title="Users and entitlements" tabs={HOME} bar="ui-accent-bar" />
        <div className="mx-auto w-full max-w-6xl px-6 py-8">
          <p className="ui-card max-w-md p-6">This page is for the Admin.</p>
        </div>
      </>
    );
  }
  const { ok, error } = await searchParams;
  const users = seeUsers
    ? await prisma.learner.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      })
    : [];
  const table = seeTable
    ? await Promise.all(TABLE_ROLES.map(async (role) => ({ role, rows: await entitlementsFor(role) })))
    : [];

  return (
    <>
      <Banner
        crumbs={CRUMBS}
        title="Users and entitlements"
        subtitle="Who has which role, and what each role may create, read, update, delete and assign."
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
              <table className="ui-table w-full text-sm">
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

        {seeUsers && (
          <section aria-labelledby="users-heading" className="ui-card p-6">
            <h2 id="users-heading" className="text-xl font-bold">Users</h2>
            <p className="mt-1 text-sm text-muted">
              {users.length} {users.length === 1 ? "account" : "accounts"}. There is one Admin; the role is set
              with <code>scripts/make-admin.ts</code>, not here.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="ui-table w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const role = asRole(u.role);
                    const fixed = role === "ADMIN" || u.id === me.id || !assignRoles;
                    return (
                      <tr key={u.id}>
                        <th scope="row">{u.name}</th>
                        <td>{u.email}</td>
                        <td>{u.createdAt.toISOString().slice(0, 10)}</td>
                        <td>
                          {fixed ? (
                            <span className={`ui-role ui-role-${role.toLowerCase()}`}>
                              {ROLE_LABEL[role]}
                              {u.id === me.id ? " (you)" : ""}
                            </span>
                          ) : (
                            <form action={setRole} className="flex items-center gap-2">
                              <input type="hidden" name="learnerId" value={u.id} />
                              <select name="role" defaultValue={role} className="ui-input w-auto py-1" aria-label={`Role for ${u.name}`}>
                                <option value="LEARNER">Learner</option>
                                <option value="TEACHER">Teacher</option>
                              </select>
                              <button className="ui-tool">Save</button>
                            </form>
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
