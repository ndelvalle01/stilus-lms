"use client";

import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Course Library", under: ["/courses", "/lessons", "/exams"] },
  { href: "/dashboard", label: "Course Performance Metrics", under: ["/dashboard"] },
  { href: "/notes", label: "Student Notes", under: ["/notes"] },
  { href: "/license", label: "License", under: ["/license"] },
];

// The main navigation in the top bar, with the current section highlighted.
export default function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="ui-nav flex flex-wrap items-center gap-1">
      {LINKS.map((l) => {
        const on = path === l.href || l.under.some((p) => path.startsWith(p));
        return (
          <a key={l.href} href={l.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            {l.label}
          </a>
        );
      })}
    </nav>
  );
}
