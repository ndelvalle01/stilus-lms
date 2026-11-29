"use client";

import { useEffect, useRef, useState } from "react";
import { savePageNote } from "@/app/notes/actions";
import { toast } from "@/app/Toaster";
import type { SavedHighlight } from "./Reader";

type Props = { lessonId: number; page: number; highlights: SavedHighlight[]; note: string; badge: string };

// "Notes on this page": the highlights made on the page being read, and one
// free-standing note for the page. The list follows the reader as highlights
// are added, edited or removed.
export default function PageNotes({ lessonId, page, highlights, note, badge }: Props) {
  const [list, setList] = useState(highlights);
  const [draft, setDraft] = useState(note);
  const [busy, setBusy] = useState(false);
  const saved = useRef(note);

  useEffect(() => {
    const onChange = (e: Event) => setList((e as CustomEvent<SavedHighlight[]>).detail);
    window.addEventListener("staxlib:highlights", onChange);
    return () => window.removeEventListener("staxlib:highlights", onChange);
  }, []);

  async function save() {
    if (draft.trim() === saved.current.trim()) return;
    setBusy(true);
    const done = await savePageNote(lessonId, page, draft);
    setBusy(false);
    if (!done.ok) return toast("The note could not be saved");
    saved.current = draft;
    toast(draft.trim() ? "Page note saved" : "Page note cleared");
  }

  // Scrolls the lesson to a highlight and flashes it.
  function show(id: number) {
    const mark = document.querySelector<HTMLElement>(`mark[data-hl="${id}"]`);
    if (!mark) return;
    mark.scrollIntoView({ block: "center", behavior: "smooth" });
    const all = document.querySelectorAll(`mark[data-hl="${id}"]`);
    all.forEach((m) => m.classList.add("flash"));
    setTimeout(() => all.forEach((m) => m.classList.remove("flash")), 1600);
  }

  const sorted = [...list].sort((a, b) => a.start - b.start);
  return (
    <section aria-label="Notes on this page" className="ui-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>Notes on this page</span>
        <a className="ui-link text-xs" href="/notes">
          All notes →
        </a>
      </div>

      <label className="mt-3 block text-sm">
        <span className="sr-only">Note for this page</span>
        <textarea
          className="ui-input text-sm"
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          placeholder="Write a note for this page…"
          maxLength={4000}
        />
      </label>
      <p className="mt-1 text-xs text-muted" aria-live="polite">
        {busy ? "Saving…" : draft.trim() === saved.current.trim() ? "Saved when you click away." : "Not saved yet."}
      </p>

      {sorted.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Select text in the lesson to highlight it. Highlights appear here.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {sorted.map((h) => (
            <li key={h.id}>
              <button type="button" className="ui-rail-quote" onClick={() => show(h.id)} title="Show in the lesson">
                <span className="ui-rail-quote-text">{h.quote}</span>
                {h.note && <span className="mt-1 block text-xs text-ink">{h.note}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
