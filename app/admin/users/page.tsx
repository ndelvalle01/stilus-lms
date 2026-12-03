import TickCourses from "@/app/admin/TickCourses";
import { isKjv } from "@/lib/kjv";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { ROLE_LABEL, asRole, can, givableRoles } from "@/lib/entitlements";
import { ADMINISTRATION } from "@/lib/menus";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { createAccount } from "@/app/admin/actions";
import { assignableCourses, manages } from "@/app/admin/manage";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };

// Accounts: create one, and the list of accounts this person can see.
async function Accounts({ searchParams }: Props) {
  const me = await requireLearner();
  const [seeUsers, addUsers] = await Promise.all([can(me, "user", "read"), can(me, "user", "create")]);
  if (!seeUsers) notFound();
  const { ok, error } = await searchParams;
  // The Admin sees every account; a Teacher sees their own and the ones they created.
  const users = await prisma.learner.findMany({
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
  });
  const courses = addUsers ? await assignableCourses(me) : [];

  return (
    <>
      <Banner
        crumbs={[{ label: ADMINISTRATION.label, href: ADMINISTRATION.href }]}
        title="Accounts"
        subtitle="Create accounts and assign their role and courses."
        tabs={[{ label: "← Administration", href: ADMINISTRATION.href }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-8 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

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
                    {givableRoles(me).map((r) => (
                      <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                    ))}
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
                  <>
                  <TickCourses bible={courses.some((c) => isKjv(c.slug))} />
                  <div className="ui-checks mt-2">
                    {courses.map((c) => (
                      <label key={c.id}>
                        <input type="checkbox" name="course" value={c.id} data-bible={isKjv(c.slug) || undefined} />
                        <span>{c.title}</span>
                      </label>
                    ))}
                  </div>
                  </>
                )}
              </fieldset>
              <button className="ui-btn mt-4">Create account</button>
            </form>
          </section>
        )}


        <section aria-labelledby="users-heading" className="ui-card p-6">
          <h2 id="users-heading" className="text-xl font-bold">All accounts</h2>
          <p className="mt-1 text-sm text-muted">
            {users.length} {users.length === 1 ? "account" : "accounts"}
            {me.role === "ADMIN"
              ? ". There is one Admin; that role is set with scripts/make-admin.ts, not here. Only you can make an account a Department Chair, Dean or President."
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
      </main>
    </>
  );
}

export default function AccountsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Accounts {...props} />
    </Suspense>
  );
}
