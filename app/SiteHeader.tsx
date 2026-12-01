import { Suspense } from "react";
import { getCurrentLearner } from "@/lib/auth";
import { ROLE_LABEL, asRole, can } from "@/lib/entitlements";
import { PLATFORM_OWNER, PLATFORM_YEAR } from "@/lib/site";
import { logout } from "@/app/account/actions";
import CommandPalette from "./CommandPalette";
import Logo from "./Logo";
import NavLinks from "./NavLinks";
import ThemePicker from "./ThemePicker";
import { headsAny } from "@/lib/departments";
import { deanOfAny } from "@/lib/colleges";
import { presidentOfAny } from "@/lib/universities";

async function AccountBar() {
  const learner = await getCurrentLearner();
  if (!learner) {
    return (
      <span className="flex items-center gap-3">
        <a className="ui-btn text-sm" href="/login">Sign in</a>
      </span>
    );
  }
  return (
    <form action={logout} className="flex items-center gap-2">
      <a className="ui-avatar" href="/account" title={`Signed in as ${learner.name}: my account`} aria-label="My account">
        {learner.name.trim().charAt(0).toUpperCase()}
      </a>
      {/* The full name; a very long one is cut with an ellipsis so the bar stays on one row */}
      <a className="ui-top-link hidden max-w-36 truncate xl:inline" href="/account" title={`${learner.name}: my account`}>
        {learner.name.trim()}
      </a>
      <button className="ui-top-link cursor-pointer">Sign out</button>
    </form>
  );
}

// A second, slim bar for teachers and the Admin, with the pages only they use.
async function StaffBar() {
  const learner = await getCurrentLearner();
  if (!learner) return null;
  const [teach, classrooms, departments, colleges, universities, reports, users, table] = await Promise.all([
    can(learner, "exam", "read"),
    can(learner, "classroom", "read"),
    can(learner, "department", "read").then((all) => all || headsAny(learner)),
    can(learner, "college", "read").then((all) => all || deanOfAny(learner)),
    can(learner, "university", "read").then((all) => all || presidentOfAny(learner)),
    can(learner, "report", "read"),
    can(learner, "user", "read"),
    can(learner, "entitlement", "read"),
  ]);
  if (!teach && !classrooms && !departments && !colleges && !universities && !reports && !users && !table) return null;
  return (
    <nav aria-label="Teaching and administration" className="ui-staff">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-6 py-1.5 text-sm">
        <span className={`ui-role ui-role-${asRole(learner.role).toLowerCase()}`}>{ROLE_LABEL[asRole(learner.role)]}</span>
        {teach && <a className="ui-top-link" href="/teach">Exam Builder</a>}
        {classrooms && <a className="ui-top-link" href="/classrooms">Classrooms</a>}
        {departments && <a className="ui-top-link" href="/departments">Departments</a>}
        {colleges && <a className="ui-top-link" href="/colleges">Colleges</a>}
        {universities && <a className="ui-top-link" href="/universities">Universities</a>}
        {reports && <a className="ui-top-link" href="/reports">Reports</a>}
        {(users || table) && <a className="ui-top-link" href="/admin">{table ? "Users and entitlements" : "Accounts"}</a>}
      </div>
    </nav>
  );
}

// Who owns the platform, as distinct from the course content it presents.

// The bar above every page: copyright line, site name, main navigation, theme selector, account.
export default function SiteHeader() {
  return (
    <div className="ui-top">
      <p className="ui-legal">
        <span className="mx-auto block max-w-6xl px-6">
          © {PLATFORM_YEAR} {PLATFORM_OWNER}. Stilus LMS is distributed under the{" "}
          <a href="/license" className="underline underline-offset-2">GNU Affero General Public License, version 3 (AGPL 3.0)</a>.
          Course content is by OpenStax under Creative Commons licenses, credited on each page.
        </span>
      </p>
      <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-2 text-sm">
        <a className="ui-brand" href="/" aria-label="Stilus LMS, Course Library">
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
      <Suspense fallback={null}>
        <StaffBar />
      </Suspense>
    </div>
  );
}
