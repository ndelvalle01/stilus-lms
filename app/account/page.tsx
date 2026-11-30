import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MIN_PASSWORD, getCurrentLearner } from "@/lib/auth";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { changePassword } from "./actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string; must?: string }> };

const ROLE: Record<string, string> = { ADMIN: "Admin", TEACHER: "Teacher", LEARNER: "Student" };

// This page reads the session itself, not through requireLearner, because it is
// where requireLearner sends people who must set a new password.
async function Account({ searchParams }: Props) {
  const me = await getCurrentLearner();
  if (!me) redirect("/login");
  const { ok, error } = await searchParams;
  const must = me.mustChangePassword;

  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title={must ? "Choose your own password" : "My account"}
        subtitle={
          must
            ? "Your password was set by someone else. Choose one only you know before going on."
            : `${me.name} · ${me.email} · ${ROLE[String(me.role)] ?? "Student"}`
        }
        tabs={must ? undefined : [{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <div className="ui-rise mx-auto w-full max-w-6xl px-6 py-8">
        <main className="ui-card max-w-md p-6 sm:p-8">
          {ok && <p className="ui-flash ui-flash-ok mb-4" role="status">{ok}</p>}
          {error && <p className="ui-flash ui-flash-error mb-4" role="alert">{error}</p>}
          <h2 className="text-xl font-bold">Change password</h2>
          <form action={changePassword} className="mt-4 space-y-4">
            <label className="block text-sm">
              {must ? "Password you were given" : "Current password"}
              <input name="current" type="password" required autoComplete="current-password" className="ui-input mt-1" />
            </label>
            <label className="block text-sm">
              New password
              <input
                name="next"
                type="password"
                required
                minLength={MIN_PASSWORD}
                maxLength={200}
                autoComplete="new-password"
                className="ui-input mt-1"
              />
              <span className="mt-1 block text-xs text-muted">At least {MIN_PASSWORD} characters. A short sentence works well.</span>
            </label>
            <label className="block text-sm">
              New password again
              <input name="again" type="password" required minLength={MIN_PASSWORD} maxLength={200} autoComplete="new-password" className="ui-input mt-1" />
            </label>
            <button className="ui-btn">Change password</button>
          </form>
          <p className="mt-6 text-sm text-muted">
            Changing your password signs you out on every other device. If you forget it, ask
            {me.role === "ADMIN" ? " whoever runs the server to reset it there." : " your teacher or the Admin to reset it."}
          </p>
        </main>
      </div>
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
