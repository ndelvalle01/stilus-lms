import { Suspense } from "react";
import { login } from "@/app/account/actions";
import Banner from "@/app/Banner";
import { LOCK_MINUTES } from "@/lib/ratelimit";
import { PLATFORM_OWNER } from "@/lib/site";

type Props = { searchParams: Promise<{ error?: string }> };

const CARD = "ui-card";
const FIELD = "ui-input mt-1";

async function ErrorNote({ searchParams }: Props) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red-600 bg-red-600/10 px-3 py-2 text-sm">
      {error === "locked"
        ? `Too many wrong tries. Wait ${LOCK_MINUTES} minutes, then try again.`
        : "That email and password do not match an account."}
    </p>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title="Sign in"
        subtitle="Your exam attempts and progress are saved to your account."
        bar="ui-accent-bar"
      />
      <div className="mx-auto w-full max-w-6xl px-6 py-8">
        <main className={`max-w-md ${CARD} p-6 sm:p-8`}>
          <Suspense>
            <ErrorNote searchParams={searchParams} />
          </Suspense>
          <form action={login} className="space-y-4">
            <label className="block text-sm">
              Email
              <input name="email" type="email" required autoComplete="username" className={FIELD} />
            </label>
            <label className="block text-sm">
              Password
              <input name="password" type="password" required autoComplete="current-password" className={FIELD} />
            </label>
            <button className="ui-btn">
              Sign in
            </button>
          </form>
          <p className="mt-6 text-sm">
            Accounts are created by a teacher or the Admin. Ask them if you need one, or if you have
            forgotten your password.
          </p>
          <p className="mt-4 border-t border-line pt-4 text-xs text-muted">
            Stilus LMS is a product of {PLATFORM_OWNER}.
          </p>
        </main>
      </div>
    </>
  );
}
