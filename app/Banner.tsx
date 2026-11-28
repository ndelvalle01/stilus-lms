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
    { label: `Chapter ${chapter.position}: ${chapter.title}` },
  ];
  return { theme: THEMES[unit?.theme ?? "violet"], crumbs };
}

export default function Banner(props: {
  crumbs: Crumb[];
  title: string;
  subtitle?: string;
  tabs?: TabLink[];
  bar: string;
}) {
  const { crumbs, title, subtitle, tabs = [], bar } = props;
  return (
    <header
      className="text-white"
      style={{ backgroundImage: "linear-gradient(135deg, #312e81, #7e22ce 55%, #c026d3)" }}
    >
      <div className="mx-auto max-w-6xl px-6 pt-8">
        <nav aria-label="Breadcrumb" className="text-sm opacity-90">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <span aria-hidden="true"> › </span>}
              {c.href ? (
                <a className="underline-offset-2 hover:underline" href={c.href}>{c.label}</a>
              ) : (
                c.label
              )}
            </span>
          ))}
        </nav>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm opacity-90">{subtitle}</p>}
      </div>

      {tabs.length > 0 ? (
        <nav
          aria-label="Page navigation"
          className="mx-auto mt-6 flex max-w-6xl flex-wrap gap-1 px-6 text-sm font-semibold"
        >
          {tabs.map((t) => (
            <a key={t.href} className="rounded-t-lg bg-white/15 px-4 py-2 hover:bg-white/30" href={t.href} title={t.title}>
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
