import { Suspense } from "react";
import { register } from "@/app/account/actions";
import Banner from "@/app/Banner";

type Props = { searchParams: Promise<{ error?: string }> };

const CARD = "ui-card";
const FIELD = "ui-input mt-1";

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
        crumbs={[{ label: "Staxlib LMS", href: "/" }]}
        title="Create account"
        subtitle="An account keeps your exam attempts and progress."
        tabs={[{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <div className="mx-auto w-full max-w-6xl px-6 py-8">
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
            <button className="ui-btn">
              Create account
            </button>
          </form>
          <p className="mt-6 text-sm">
            Already have an account? <a className="ui-link" href="/login">Sign in</a>
          </p>
        </main>
      </div>
    </>
  );
}
