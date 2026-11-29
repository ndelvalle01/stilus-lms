"use client";

import { useEffect, useState } from "react";

type Heading = { id: string; text: string; level: number };

// "On this page": the headings of the lesson page being read, as jump links.
// It reads them from the page itself, so it always matches what is shown.
export default function Outline({ cardClass, badge }: { cardClass: string; badge: string }) {
  const [headings, setHeadings] = useState<Heading[]>([]);

  useEffect(() => {
    const found = Array.from(document.querySelectorAll<HTMLElement>("#lesson-article :is(h2, h3)")).map((h, i) => {
      if (!h.id) h.id = `section-${i + 1}`;
      return { id: h.id, text: h.textContent?.trim() ?? "", level: h.tagName === "H3" ? 3 : 2 };
    });
    setHeadings(found.filter((h) => h.text));
  }, []);

  if (headings.length < 2) return null;
  return (
    <nav aria-label="On this page" className={`${cardClass} p-4`}>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>On this page</span>
      <ol className="mt-3 space-y-1 text-sm">
        {headings.map((h) => (
          <li key={h.id} className={h.level === 3 ? "pl-3" : undefined}>
            <a className="ui-nav-item" href={`#${h.id}`}>
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
