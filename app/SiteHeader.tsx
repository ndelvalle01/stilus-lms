import { Suspense } from "react";
import { getCurrentLearner } from "@/lib/auth";
import { ROLE_LABEL, asRole } from "@/lib/entitlements";
import { PLATFORM_OWNER, PLATFORM_YEAR } from "@/lib/site";
import { logout } from "@/app/account/actions";
import CommandPalette from "./CommandPalette";
import Logo from "./Logo";
import NavLinks from "./NavLinks";
import ThemePicker from "./ThemePicker";
import { CAMPUS, campusLinks } from "@/lib/campus";
import { ADMINISTRATION, TEACHER_GUIDE, TEACHING, adminLinks, showsTeacherGuide, teachingLinks } from "@/lib/menus";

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
      <a className="ui-top-link hidden max-w-28 truncate xl:inline" href="/account" title={`${learner.name}: my account`}>
        {learner.name.trim()}
      </a>
      <button className="ui-top-link cursor-pointer">Sign out</button>
    </form>
  );
}

// One parent in the staff bar. A single page is linked directly; two or more sit
// under the parent, which opens its own page and lists them on hover or focus.
function MenuGroup({ parent, links }: { parent: { href: string; label: string }; links: { id: string; href: string; label: string }[] }) {
  if (links.length === 0) return null;
  if (links.length === 1) return <a className="ui-top-link" href={links[0].href}>{links[0].label}</a>;
  return (
    <div className="ui-group">
      <a className="ui-top-link" href={parent.href} aria-haspopup="true">
        {parent.label} <span className="ui-group-caret" aria-hidden="true">▾</span>
      </a>
      <ul className="ui-group-menu" aria-label={`${parent.label} pages`}>
        {links.map((link) => (
          <li key={link.id}>
            <a href={link.href}>{link.label}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A second, slim bar for teachers and the Admin, with the pages only they use,
// grouped under three parents: Teaching, Campus and Administration, and a link
// to the teacher guide, which opens on the company site in a new tab.
async function StaffBar() {
  const learner = await getCurrentLearner();
  if (!learner) return null;
  const [teaching, campus, administration] = await Promise.all([
    teachingLinks(learner),
    campusLinks(learner),
    adminLinks(learner),
  ]);
  const guide = showsTeacherGuide(learner);
  if (teaching.length + campus.length + administration.length === 0 && !guide) return null;
  return (
    <nav aria-label="Teaching and administration" className="ui-staff">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-6 py-1.5 text-sm">
        <span className={`ui-role ui-role-${asRole(learner.role).toLowerCase()}`}>{ROLE_LABEL[asRole(learner.role)]}</span>
        <MenuGroup parent={TEACHING} links={teaching} />
        <MenuGroup parent={CAMPUS} links={campus} />
        <MenuGroup parent={ADMINISTRATION} links={administration} />
        {guide && (
          <a className="ui-top-link" href={TEACHER_GUIDE.href} target="_blank" rel="noopener noreferrer">
            {TEACHER_GUIDE.label}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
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
          Course content is credited on each page; OpenStax textbooks are under Creative Commons licenses.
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
