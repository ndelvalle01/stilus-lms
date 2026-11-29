"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deleteHighlight, saveHighlight, toggleBookmark, updateHighlightNote } from "@/app/notes/actions";
import { toast } from "@/app/Toaster";

export type SavedHighlight = { id: number; start: number; end: number; quote: string; note: string | null };

type Props = {
  lessonId: number;
  page: number;
  html: string;
  cardClass: string;
  prevHref: string | null; // previous page, or the previous lesson from page 1
  nextHref: string | null; // next page, or the next lesson from the last page
  highlights: SavedHighlight[];
  bookmarked: boolean;
  signedIn: boolean;
  justCompleted: boolean;
};

const SCALES = [0.9, 1, 1.15, 1.3, 1.5];
const SCALE_KEY = "staxlib-read-scale";
const FOCUS_KEY = "staxlib-focus";
const MAX_QUOTE = 2000;

// Where a selection sits in the page's text, counted in characters from the start.
function offsetsOf(root: HTMLElement, range: Range) {
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const quote = range.toString();
  return { start, end: start + quote.length, quote };
}

// Wraps a saved passage in <mark> tags. If the lesson text has changed since the
// highlight was made (a re-import), the passage is found again by its wording.
function paint(root: HTMLElement, h: SavedHighlight) {
  let { start, end } = h;
  const text = root.textContent ?? "";
  if (text.slice(start, end) !== h.quote) {
    const at = text.indexOf(h.quote);
    if (at < 0) return;
    start = at;
    end = at + h.quote.length;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits: { node: Text; from: number; to: number }[] = [];
  let pos = 0;
  for (let n = walker.nextNode() as Text | null; n && pos < end; n = walker.nextNode() as Text | null) {
    const from = Math.max(start, pos);
    const to = Math.min(end, pos + n.data.length);
    // Formulas and drawings are left unwrapped: a <mark> inside them breaks their layout.
    if (from < to && !n.parentElement?.closest("math, svg, mark[data-hl]")) {
      hits.push({ node: n, from: from - pos, to: to - pos });
    }
    pos += n.data.length;
  }
  for (const { node, from, to } of hits) {
    const piece = from > 0 ? node.splitText(from) : node;
    if (to - from < piece.data.length) piece.splitText(to - from);
    if (!piece.data.trim()) continue;
    const mark = document.createElement("mark");
    mark.className = h.note ? "hl has-note" : "hl";
    mark.dataset.hl = String(h.id);
    piece.replaceWith(mark);
    mark.appendChild(piece);
  }
}

function unpaint(root: HTMLElement, id: number) {
  root.querySelectorAll(`mark[data-hl="${id}"]`).forEach((mark) => {
    const parent = mark.parentNode;
    mark.replaceWith(...Array.from(mark.childNodes));
    parent?.normalize();
  });
}

// The lesson text with its reading tools: text size, focus mode, bookmark,
// arrow-key page turning, a reading-progress bar, and highlights with notes.
export default function Reader(props: Props) {
  const { lessonId, page, html, cardClass, prevHref, nextHref, signedIn } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const [notes, setNotes] = useState(() => new Map(props.highlights.map((h) => [h.id, h])));
  const [bookmarked, setBookmarked] = useState(props.bookmarked);
  const [focus, setFocus] = useState(false);
  const [progress, setProgress] = useState(0);
  // A fresh selection waiting for "Highlight", and the highlight whose note is open.
  const [pending, setPending] = useState<{ start: number; end: number; quote: string; x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<{ id: number; x: number; y: number } | null>(null);
  const [draft, setDraft] = useState("");

  // The lesson text itself. Kept in a memo so React never re-creates it and wipes the highlights.
  const body = useMemo(
    () => <article id="lesson-article" ref={article} className={cardClass} dangerouslySetInnerHTML={{ __html: html }} />,
    [html, cardClass]
  );

  // Tell the "Notes on this page" panel whenever the highlights change.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("staxlib:highlights", { detail: [...notes.values()] }));
  }, [notes]);

  // Paint the saved highlights once the text is on the page.
  useEffect(() => {
    const root = article.current;
    if (!root) return;
    for (const h of props.highlights) paint(root, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  useEffect(() => {
    setFocus(document.documentElement.dataset.focus === "on");
    if (props.justCompleted) toast("Lesson complete ✓");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reading progress: how far down this page of the lesson you have scrolled.
  useEffect(() => {
    const measure = () => {
      const root = article.current;
      if (!root) return;
      const box = root.getBoundingClientRect();
      const span = box.height - window.innerHeight * 0.6;
      const read = Math.min(Math.max(-box.top + window.innerHeight * 0.4, 0), Math.max(span, 1));
      setProgress(span <= 0 ? 100 : Math.round((read / span) * 100));
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [html]);

  const setFocusMode = useCallback((on: boolean) => {
    setFocus(on);
    if (on) document.documentElement.dataset.focus = "on";
    else delete document.documentElement.dataset.focus;
    try {
      if (on) sessionStorage.setItem(FOCUS_KEY, "on");
      else sessionStorage.removeItem(FOCUS_KEY);
    } catch {
      // storage unavailable: focus mode lasts for this page only
    }
  }, []);

  function resize(step: number) {
    const style = document.documentElement.style;
    const now = parseFloat(style.getPropertyValue("--read-scale")) || 1;
    const at = SCALES.reduce((best, s, i) => (Math.abs(s - now) < Math.abs(SCALES[best] - now) ? i : best), 0);
    const next = SCALES[Math.min(Math.max(at + step, 0), SCALES.length - 1)];
    style.setProperty("--read-scale", String(next));
    try {
      localStorage.setItem(SCALE_KEY, String(next));
    } catch {
      // storage unavailable: the size lasts for this page only
    }
  }

  // Arrow keys turn pages; F toggles focus mode; Esc closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector(".ui-palette")) return;
      // Esc works even while typing a note; the other keys do not.
      if (e.key === "Escape") {
        if (editing || pending) {
          setEditing(null);
          setPending(null);
        } else if (document.documentElement.dataset.focus === "on") setFocusMode(false);
        return;
      }
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (e.key === "ArrowRight" && nextHref) window.location.href = nextHref;
      else if (e.key === "ArrowLeft" && prevHref) window.location.href = prevHref;
      else if (e.key.toLowerCase() === "f") setFocusMode(document.documentElement.dataset.focus !== "on");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nextHref, prevHref, editing, pending, setFocusMode]);

  // Position of a popover, relative to the reader, under a rectangle on screen.
  const under = (rect: DOMRect) => {
    const box = wrap.current!.getBoundingClientRect();
    const x = Math.min(Math.max(rect.left + rect.width / 2 - box.left, 150), Math.max(box.width - 150, 150));
    return { x, y: rect.bottom - box.top + 8 };
  };

  // Selecting text offers "Highlight"; clicking a highlight opens its note.
  useEffect(() => {
    const root = article.current;
    if (!root) return;
    const onSelect = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return setPending(null);
      const range = sel.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return setPending(null);
      const found = offsetsOf(root, range);
      if (found.quote.trim().length < 2 || found.quote.length > MAX_QUOTE) return setPending(null);
      setEditing(null);
      setPending({ ...found, ...under(range.getBoundingClientRect()) });
    };
    const onUp = () => setTimeout(onSelect, 0);
    const onClick = (e: MouseEvent) => {
      const mark = (e.target as HTMLElement).closest?.("mark[data-hl]") as HTMLElement | null;
      if (!mark || !window.getSelection()?.isCollapsed) return;
      const id = Number(mark.dataset.hl);
      setPending(null);
      setDraft(notes.get(id)?.note ?? "");
      setEditing({ id, ...under(mark.getBoundingClientRect()) });
    };
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchend", onUp);
    root.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchend", onUp);
      root.removeEventListener("click", onClick);
    };
  }, [notes, html]);

  async function addHighlight(withNote: boolean) {
    const root = article.current;
    if (!pending || !root) return;
    const { start, end, quote, x, y } = pending;
    setPending(null);
    window.getSelection()?.removeAllRanges();
    if ([...notes.values()].some((h) => h.start === start && h.end === end)) return toast("That passage is already highlighted");
    const saved = await saveHighlight({ lessonId, page, start, end, quote });
    if (!saved.ok) return toast(saved.reason === "signed-out" ? "Sign in to save highlights" : "That selection could not be saved");
    const h: SavedHighlight = { id: saved.id, start, end, quote, note: null };
    paint(root, h);
    setNotes((m) => new Map(m).set(h.id, h));
    if (withNote) {
      setDraft("");
      setEditing({ id: h.id, x, y });
    } else toast("Highlight saved");
  }

  async function saveNote() {
    if (!editing) return;
    const { id } = editing;
    const note = draft.trim() || null;
    setEditing(null);
    const done = await updateHighlightNote(id, draft);
    if (!done.ok) return toast("The note could not be saved");
    setNotes((m) => {
      const old = m.get(id);
      return old ? new Map(m).set(id, { ...old, note }) : m;
    });
    article.current?.querySelectorAll(`mark[data-hl="${id}"]`).forEach((mk) => mk.classList.toggle("has-note", !!note));
    toast(note ? "Note saved" : "Note cleared");
  }

  async function removeHighlight() {
    if (!editing) return;
    const { id } = editing;
    setEditing(null);
    const done = await deleteHighlight(id);
    if (!done.ok) return toast("The highlight could not be removed");
    if (article.current) unpaint(article.current, id);
    setNotes((m) => {
      const next = new Map(m);
      next.delete(id);
      return next;
    });
    toast("Highlight removed");
  }

  async function flipBookmark() {
    const result = await toggleBookmark(lessonId, page);
    if (!result.ok) return toast("Sign in to bookmark pages");
    setBookmarked(result.bookmarked);
    toast(result.bookmarked ? "Page bookmarked" : "Bookmark removed");
  }

  return (
    <div ref={wrap} className="relative">
      <div className="ui-read-progress" aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>

      <div className="ui-read-tools" role="toolbar" aria-label="Reading tools">
        <button type="button" className="ui-tool" onClick={() => resize(-1)} aria-label="Smaller text" title="Smaller text">
          A−
        </button>
        <button type="button" className="ui-tool" onClick={() => resize(1)} aria-label="Larger text" title="Larger text">
          A+
        </button>
        <button
          type="button"
          className="ui-tool"
          aria-pressed={focus}
          onClick={() => setFocusMode(!focus)}
          title="Hide everything but the lesson (F)"
        >
          {focus ? "Exit focus" : "Focus"}
        </button>
        {signedIn && (
          <button type="button" className="ui-tool" aria-pressed={bookmarked} onClick={flipBookmark}>
            {bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
        )}
        <span className="ml-auto hidden text-xs text-muted md:inline">
          ← → turn pages{signedIn ? " · select text to highlight" : ""}
        </span>
      </div>

      {body}

      {pending && (
        <div className="ui-pop" style={{ left: pending.x, top: pending.y }} onMouseUp={(e) => e.stopPropagation()}>
          {signedIn ? (
            <>
              <button type="button" className="ui-tool" onClick={() => addHighlight(false)}>
                Highlight
              </button>
              <button type="button" className="ui-tool" onClick={() => addHighlight(true)}>
                Highlight + note
              </button>
            </>
          ) : (
            <a className="ui-link text-sm" href="/login">
              Sign in to highlight
            </a>
          )}
        </div>
      )}

      {editing && (
        <div
          className="ui-pop ui-pop-note"
          style={{ left: editing.x, top: editing.y }}
          role="dialog"
          aria-label="Highlight note"
          onMouseUp={(e) => e.stopPropagation()}
        >
          <p className="ui-pop-quote">{notes.get(editing.id)?.quote}</p>
          <textarea
            className="ui-input mt-2"
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a note…"
            aria-label="Note"
            autoFocus
          />
          <div className="mt-2 flex items-center gap-2">
            <button type="button" className="ui-btn text-sm" onClick={saveNote}>
              Save note
            </button>
            <button type="button" className="ui-tool" onClick={removeHighlight}>
              Remove highlight
            </button>
            <button type="button" className="ui-tool ml-auto" onClick={() => setEditing(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
