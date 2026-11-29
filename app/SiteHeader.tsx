import { Suspense } from "react";
import { getCurrentLearner } from "@/lib/auth";
import { logout } from "@/app/account/actions";
import CommandPalette from "./CommandPalette";
import Logo from "./Logo";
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

// Who owns the platform, as distinct from the course content it presents.
const PLATFORM_OWNER = "delvacomm, LLC";
const PLATFORM_YEAR = 2026; // year the platform design was first published

// The bar above every page: copyright line, site name, main navigation, theme selector, account.
export default function SiteHeader() {
  return (
    <div className="ui-top">
      <p className="ui-legal">
        <span className="mx-auto block max-w-6xl px-6">
          © {PLATFORM_YEAR} {PLATFORM_OWNER}. StaxLib LMS platform design and software. All rights
          reserved. Course content is by OpenStax under Creative Commons licenses, credited on each page.
        </span>
      </p>
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-2 text-sm">
        <a className="ui-brand" href="/" aria-label="StaxLib LMS, Course Library">
          <Logo className="h-[30px] w-auto" />
        </a>
        <Suspense fallback={<span />}>
          <NavLinks />
        </Suspense>
        <div className="flex items-center gap-3">
          <CommandPalette />
          <ThemePicker />
          <Suspense fallback={<span>…</span>}>
            <AccountBar />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
