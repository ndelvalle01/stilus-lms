import { Suspense } from "react";
import { login } from "@/app/account/actions";
import Banner from "@/app/Banner";

type Props = { searchParams: Promise<{ error?: string }> };

const CARD =
  "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";
const FIELD =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700";

async function ErrorNote({ searchParams }: Props) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red-600 bg-red-600/10 px-3 py-2 text-sm">
      That email and password do not match an account.
    </p>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <>
      <Banner
        crumbs={[{ label: "OpenStax LMS", href: "/" }]}
        title="Sign in"
        subtitle="Your exam attempts and progress are saved to your account."
        tabs={[{ label: "⌂ All courses", href: "/" }]}
        bar="bg-violet-600"
      />
      <div className="mx-auto max-w-6xl px-6 py-8">
        <main className={`max-w-md ${CARD} p-6 sm:p-8`}>
          <Suspense>
            <ErrorNote searchParams={searchParams} />
          </Suspense>
          <form action={login} className="space-y-4">
            <label className="block text-sm">
              Email
              <input name="email" type="email" required className={FIELD} />
            </label>
            <label className="block text-sm">
              Password
              <input name="password" type="password" required className={FIELD} />
            </label>
            <button className="rounded-full bg-violet-600 px-5 py-2 font-semibold text-white hover:bg-violet-500">
              Sign in
            </button>
          </form>
          <p className="mt-6 text-sm">
            No account yet? <a className="underline" href="/register">Create one</a>
          </p>
        </main>
      </div>
    </>
  );
}
