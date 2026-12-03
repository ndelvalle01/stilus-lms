import { partWords } from "@/lib/parts";
import { unitFor } from "@/lib/units";
import { THEMES } from "@/app/themes";

type Crumb = { label: string; href?: string };
type TabLink = { label: string; href: string; title?: string };

// Works out the breadcrumb and accent color for any page that belongs to a chapter.
export function chapterFrame(
  course: { slug: string; title: string },
  chapter: { position: number; title: string }
) {
  const unit = unitFor(course.slug, chapter.position);
  const crumbs: Crumb[] = [
    { label: course.title, href: `/courses/${course.slug}` },
    ...(unit ? [{ label: unit.label }] : []),
    { label: `${partWords(course.slug).One} ${chapter.position}: ${chapter.title}` },
  ];
  return { theme: THEMES[unit?.theme ?? "violet"], crumbs };
}

// The header of every page below the Course Library: breadcrumb, title, page links.
export default function Banner(props: {
  crumbs: Crumb[];
  title: string;
  subtitle?: string;
  tabs?: TabLink[];
  bar: string;
}) {
  const { crumbs, title, subtitle, tabs = [], bar } = props;
  return (
    <header className="ui-hero">
      <div className="mx-auto max-w-6xl px-6 pt-8">
        <nav aria-label="Breadcrumb" className="ui-hero-muted text-sm">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <span aria-hidden="true"> › </span>}
              {c.href ? (
                <a className="ui-crumb" href={c.href}>{c.label}</a>
              ) : (
                c.label
              )}
            </span>
          ))}
        </nav>
        <h1 className="ui-hero-title mt-3 text-3xl sm:text-4xl">{title}</h1>
        {subtitle && <p className="ui-hero-muted mt-2 text-sm">{subtitle}</p>}
      </div>

      {tabs.length > 0 ? (
        <nav
          aria-label="Page navigation"
          className="mx-auto mt-5 flex max-w-6xl flex-wrap gap-2 px-6 pb-6 text-sm"
        >
          {tabs.map((t) => (
            <a key={t.href} className="ui-hero-tab" href={t.href} title={t.title}>
              {t.label}
            </a>
          ))}
        </nav>
      ) : (
        <div className="h-8" />
      )}
      <div className={`h-1.5 ${bar}`} />
    </header>
  );
}
