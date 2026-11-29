import { Suspense } from "react";
import { getCurrentLearner } from "@/lib/auth";
import { logout } from "@/app/account/actions";

async function AccountBar() {
  const learner = await getCurrentLearner();
  if (!learner) {
    return (
      <span className="flex gap-4">
        <a className="hover:underline" href="/login">Sign in</a>
        <a className="hover:underline" href="/register">Create account</a>
      </span>
    );
  }
  return (
    <form action={logout} className="flex items-center gap-4">
      <a className="hover:underline" href="/dashboard">Course Performance Metrics</a>
      <span>Signed in as {learner.name}</span>
      <button className="underline">Sign out</button>
    </form>
  );
}

// The slim bar above every page's banner.
export default function SiteHeader() {
  return (
    <div className="text-white" style={{ backgroundColor: "#1e1b4b" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-2 text-sm">
        <a className="font-semibold" href="/">OpenStax LMS</a>
        <Suspense fallback={<span>…</span>}>
          <AccountBar />
        </Suspense>
      </div>
    </div>
  );
}
