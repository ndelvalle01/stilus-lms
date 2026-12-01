"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { THEMES_LIST, THEME_KEY } from "./theme-list";

// The theme selector in the top bar: one "Themes" pill showing the current
// theme's swatch. Clicking it opens a row of the themes by name; choosing one
// restyles the whole site at once and remembers the choice in this browser.
export default function ThemePicker() {
  const [current, setCurrent] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);

  // The theme was already applied by the script in app/layout.tsx; read it back.
  // It also follows a change made elsewhere, such as from the search box.
  useEffect(() => {
    setCurrent(document.documentElement.dataset.theme ?? "clean");
    const follow = (e: Event) => setCurrent(String((e as CustomEvent).detail));
    window.addEventListener("stilus:theme", follow);
    return () => window.removeEventListener("stilus:theme", follow);
  }, []);

  // While the row is open, a click anywhere else or the Escape key closes it.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      pill.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // The row hangs from the pill's right edge. Where the pill sits too far left
  // for that (a phone, where the bar wraps), slide the row back inside the window.
  useLayoutEffect(() => {
    const el = row.current;
    if (!open || !el) return;
    el.style.transform = "";
    const { left } = el.getBoundingClientRect();
    if (left < 8) el.style.transform = `translateX(${Math.ceil(8 - left)}px)`;
  }, [open]);

  function choose(id: string) {
    document.documentElement.dataset.theme = id;
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {
      // private browsing: the theme still applies until the tab is closed
    }
    setCurrent(id);
  }

  const shown = THEMES_LIST.find((t) => t.id === current) ?? THEMES_LIST[0];

  return (
    <div className="ui-themes" ref={box}>
      <button
        ref={pill}
        type="button"
        className="ui-theme-pill"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="theme-row"
        title={`Theme: ${shown.label}. Click to choose another.`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={`ui-swatch t-${shown.id}`} aria-hidden="true" />
        Themes
        <span className="ui-theme-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div id="theme-row" ref={row} className="ui-theme-row" role="group" aria-label="Choose a theme">
          {THEMES_LIST.map((t) => (
            <button
              key={t.id}
              type="button"
              className="ui-theme-option"
              aria-pressed={current === t.id}
              onClick={() => choose(t.id)}
            >
              <span className={`ui-swatch t-${t.id}`} aria-hidden="true" />
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
