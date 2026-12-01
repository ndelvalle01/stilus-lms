"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { THEMES_LIST, THEME_KEY } from "./theme-list";

type Item = { key: string; group: string; label: string; detail?: string; excerpt?: string; run: () => void };
type Found = {
  courses: { slug: string; title: string }[];
  lessons: { id: number; title: string; course: string; chapter: string; page: number; excerpt: string }[];
};

const go = (href: string) => () => {
  window.location.href = href;
};

function setTheme(id: string) {
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    // private browsing: applies until the tab is closed
  }
  window.dispatchEvent(new CustomEvent("stilus:theme", { detail: id }));
}

// Things you can jump to without searching.
const PAGES: Item[] = [
  { key: "p-library", group: "Go to", label: "Course Library", run: go("/") },
  { key: "p-metrics", group: "Go to", label: "Course Performance Metrics", run: go("/dashboard") },
  { key: "p-notes", group: "Go to", label: "Student Notes", detail: "Highlights and bookmarks", run: go("/notes") },
  ...THEMES_LIST.map((t) => ({
    key: `t-${t.id}`,
    group: "Theme",
    label: `Switch to ${t.label} theme`,
    run: () => setTheme(t.id),
  })),
];

// The search box in the top bar. Opens with Ctrl+K (or ⌘K, or "/"), searches
// course titles, lesson titles and lesson text, and is driven from the keyboard.
export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found>({ courses: [], lessons: [] });
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // Open and close from the keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFound({ courses: [], lessons: [] });
    setActive(0);
    const t = setTimeout(() => input.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open]);

  // Search a moment after typing stops, dropping answers to earlier questions.
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) {
      setFound({ courses: [], lessons: [] });
      setBusy(false);
      return;
    }
    setBusy(true);
    const stop = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: stop.signal })
        .then((r) => r.json())
        .then((data: Found) => {
          setFound(data);
          setBusy(false);
        })
        .catch(() => {
          if (!stop.signal.aborted) setBusy(false);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [q]);

  const items = useMemo<Item[]>(() => {
    const needle = q.toLowerCase();
    const pages = PAGES.filter((p) => !needle || p.label.toLowerCase().includes(needle));
    const courses = found.courses.map((c) => ({
      key: `c-${c.slug}`,
      group: "Courses",
      label: c.title,
      run: go(`/courses/${c.slug}`),
    }));
    const lessons = found.lessons.map((l) => ({
      key: `l-${l.id}-${l.page}`,
      group: l.excerpt ? "In lesson text" : "Lessons",
      label: l.title,
      detail: `${l.course} · ${l.chapter}${l.page > 1 ? ` · page ${l.page}` : ""}`,
      excerpt: l.excerpt,
      run: go(`/lessons/${l.id}${l.page > 1 ? `?page=${l.page}` : ""}`),
    }));
    return [...courses, ...lessons, ...pages];
  }, [q, found]);

  useEffect(() => setActive(0), [items.length, q]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault();
      items[active].run();
      setOpen(false);
    }
  }

  return (
    <>
      <button type="button" className="ui-search-button" onClick={() => setOpen(true)} aria-label="Search (Ctrl+K)" title="Search courses, lessons and lesson text">
        <span aria-hidden="true">⌕</span>
        <kbd className="hidden md:inline">Ctrl K</kbd>
      </button>

      {open && (
        <div className="ui-palette-backdrop" onMouseDown={() => setOpen(false)}>
          <div
            className="ui-palette"
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={onKeyDown}
          >
            <input
              ref={input}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search courses, lessons and lesson text…"
              aria-label="Search courses, lessons and lesson text"
              className="ui-palette-input"
              autoComplete="off"
              spellCheck={false}
            />
            <div ref={list} className="ui-palette-list" role="listbox" aria-label="Results">
              {items.length === 0 && (
                <p className="px-4 py-6 text-sm text-muted">{busy ? "Searching…" : "Nothing matches that."}</p>
              )}
              {items.map((item, i) => (
                <div key={item.key}>
                  {(i === 0 || items[i - 1].group !== item.group) && <p className="ui-palette-group">{item.group}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    className="ui-palette-item"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => {
                      item.run();
                      setOpen(false);
                    }}
                  >
                    <span className="block font-medium">{item.label}</span>
                    {item.detail && <span className="block text-xs text-muted">{item.detail}</span>}
                    {item.excerpt && <span className="mt-1 block text-xs text-muted">{item.excerpt}</span>}
                  </button>
                </div>
              ))}
            </div>
            <p className="ui-palette-foot">
              <kbd>↑</kbd> <kbd>↓</kbd> to move · <kbd>Enter</kbd> to open · <kbd>Esc</kbd> to close
              {busy && items.length > 0 ? " · searching…" : ""}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
