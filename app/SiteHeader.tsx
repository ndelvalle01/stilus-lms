import { Suspense } from "react";
import { getCurrentLearner } from "@/lib/auth";
import { logout } from "@/app/account/actions";
import NavLinks from "./NavLinks";
import ThemePicker from "./ThemePicker";

async function AccountBar() {
  const learner = await getCurrentLearner();
  if (!learner) {
    return (
      <span className="flex items-center gap-3">
        <a className="ui-top-link" href="/login">Sign in</a>
        <a className="ui-btn text-sm" href="/register">Create account</a>
      </span>
    );
  }
  return (
    <form action={logout} className="flex items-center gap-3">
      <span className="ui-avatar" title={`Signed in as ${learner.name}`} aria-hidden="true">
        {learner.name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="hidden lg:inline">{learner.name}</span>
      <button className="ui-top-link cursor-pointer">Sign out</button>
    </form>
  );
}

// The bar above every page: site name, main navigation, theme selector, account.
export default function SiteHeader() {
  return (
    <div className="ui-top">
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-2 text-sm">
        <a className="ui-brand" href="/">
          <span className="ui-mark">S</span>
          Staxlib LMS
        </a>
        <Suspense fallback={<span />}>
          <NavLinks />
        </Suspense>
        <div className="flex items-center gap-4">
          <ThemePicker />
          <Suspense fallback={<span>…</span>}>
            <AccountBar />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
