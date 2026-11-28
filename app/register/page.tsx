import { Suspense } from "react";
import { register } from "@/app/account/actions";
import Banner from "@/app/Banner";

type Props = { searchParams: Promise<{ error?: string }> };

const CARD =
  "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";
const FIELD =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700";

const ERRORS: Record<string, string> = {
  fields: "Enter your name and a valid email address.",
  password: "Use a password of at least 8 characters.",
  taken: "An account with that email already exists.",
};

async function ErrorNote({ searchParams }: Props) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red-600 bg-red-600/10 px-3 py-2 text-sm">
      {ERRORS[error] ?? "Something went wrong. Try again."}
    </p>
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <>
      <Banner
        crumbs={[{ label: "OpenStax LMS", href: "/" }]}
        title="Create account"
        subtitle="An account keeps your exam attempts and progress."
        tabs={[{ label: "⌂ All courses", href: "/" }]}
        bar="bg-violet-600"
      />
      <div className="mx-auto max-w-6xl px-6 py-8">
        <main className={`max-w-md ${CARD} p-6 sm:p-8`}>
          <Suspense>
            <ErrorNote searchParams={searchParams} />
          </Suspense>
          <form action={register} className="space-y-4">
            <label className="block text-sm">
              Name
              <input name="name" required className={FIELD} />
            </label>
            <label className="block text-sm">
              Email
              <input name="email" type="email" required className={FIELD} />
            </label>
            <label className="block text-sm">
              Password (at least 8 characters)
              <input name="password" type="password" required minLength={8} className={FIELD} />
            </label>
            <button className="rounded-full bg-violet-600 px-5 py-2 font-semibold text-white hover:bg-violet-500">
              Create account
            </button>
          </form>
          <p className="mt-6 text-sm">
            Already have an account? <a className="underline" href="/login">Sign in</a>
          </p>
        </main>
      </div>
    </>
  );
}
