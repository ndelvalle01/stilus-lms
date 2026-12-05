import TickCourses from "@/app/admin/TickCourses";
import { isKjv } from "@/lib/kjv";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { licenceScope } from "@/lib/org";
import { requireLearner } from "@/lib/auth";
import { ROLE_LABEL, asRole, can, givableRoles } from "@/lib/entitlements";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { resetPassword, saveAccount } from "@/app/admin/actions";
import { assignableCourses, manages } from "@/app/admin/manage";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

async function Account({ params, searchParams }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const account = await prisma.learner.findUnique({
    where: { id },
    include: {
      createdBy: { select: { name: true } },
      enrollments: { where: await licenceScope(), select: { courseId: true, course: { select: { title: true } } } },
    },
  });
  if (!account || !manages(me, account) || !(await can(me, "user", "read"))) notFound();

  const { ok, error } = await searchParams;
  const [mayAssign, mayReset, courses] = await Promise.all([
    can(me, "user", "assign"),
    can(me, "user", "update"),
    assignableCourses(me),
  ]);
  const has = new Set(account.enrollments.map((e) => e.courseId));
  const mine = new Set(courses.map((c) => c.id));
  // Courses the account has that the signed-in person cannot hand out or take away.
  const fixed = account.enrollments.filter((e) => !mine.has(e.courseId));
  const role = asRole(account.role);

  return (
    <>
      <Banner
        crumbs={[{ label: "Accounts", href: "/admin/users" }]}
        title={account.name}
        subtitle={`${account.email} · ${ROLE_LABEL[role]} · created ${account.createdAt.toISOString().slice(0, 10)}${
          account.createdBy ? ` by ${account.createdBy.name}` : ""
        }`}
        tabs={[{ label: "← All accounts", href: "/admin/users" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {mayAssign && (
          <form action={saveAccount} className="ui-card p-6">
            <input type="hidden" name="learnerId" value={account.id} />
            <h2 className="text-xl font-bold">Role and courses</h2>
            <label className="mt-4 block max-w-xs text-sm">
              <span className="ui-label">Role</span>
              <select name="role" defaultValue={role} className="ui-input mt-1">
                {givableRoles(me).map((r) => (
                  <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                ))}
              </select>
            </label>
            <fieldset className="mt-5">
              <legend className="ui-label">Courses this account may open ({courses.length} you can assign)</legend>
              {courses.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No courses are assigned to you, so you have none to hand out.</p>
              ) : (
                <>
                <TickCourses bible={courses.some((c) => isKjv(c.slug))} />
                <div className="ui-checks mt-2">
                  {courses.map((c) => (
                    <label key={c.id}>
                      <input type="checkbox" name="course" value={c.id} defaultChecked={has.has(c.id)} data-bible={isKjv(c.slug) || undefined} />
                      <span>{c.title}</span>
                    </label>
                  ))}
                </div>
                </>
              )}
            </fieldset>
            {fixed.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                Also assigned by someone else: {fixed.map((e) => e.course.title).join(", ")}.
              </p>
            )}
            <button className="ui-btn mt-5">Save role and courses</button>
          </form>
        )}

        {mayReset && (
          <form action={resetPassword} className="ui-card p-6">
            <input type="hidden" name="learnerId" value={account.id} />
            <h2 className="text-xl font-bold">Reset password</h2>
            <p className="mt-1 text-sm text-muted">
              Sets a temporary password and signs this account out everywhere. At the next sign-in the person must choose their own. Pass the new password on yourself;
              the site sends no email.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block min-w-64 text-sm">
                <span className="ui-label">New password</span>
                <input name="password" type="text" minLength={8} required autoComplete="off" className="ui-input mt-1" />
              </label>
              <button className="ui-btn-ghost">Set password</button>
            </div>
          </form>
        )}
      </main>
    </>
  );
}

export default function AccountPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Account {...props} />
    </Suspense>
  );
}
