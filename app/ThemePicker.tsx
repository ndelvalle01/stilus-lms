"use client";

import { useEffect, useState } from "react";
import { THEMES_LIST, THEME_KEY } from "./theme-list";

// Four colour swatches in the top bar. Clicking one restyles the whole site
// at once and remembers the choice in this browser.
export default function ThemePicker() {
  const [current, setCurrent] = useState<string | null>(null);

  // The theme was already applied by the script in app/layout.tsx; read it back.
  // It also follows a change made elsewhere, such as from the search box.
  useEffect(() => {
    setCurrent(document.documentElement.dataset.theme ?? "clean");
    const follow = (e: Event) => setCurrent(String((e as CustomEvent).detail));
    window.addEventListener("staxlib:theme", follow);
    return () => window.removeEventListener("staxlib:theme", follow);
  }, []);

  function choose(id: string) {
    document.documentElement.dataset.theme = id;
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {
      // private browsing: the theme still applies until the tab is closed
    }
    setCurrent(id);
  }

  return (
    <div className="ui-swatches" role="group" aria-label="Theme">
      {THEMES_LIST.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`ui-swatch t-${t.id}`}
          title={`${t.label} theme`}
          aria-label={`${t.label} theme`}
          aria-pressed={current === t.id}
          onClick={() => choose(t.id)}
        />
      ))}
    </div>
  );
}
