"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { deleteHighlight, saveHighlight, updateHighlightNote } from "@/app/notes/actions";
import { toast } from "@/app/Toaster";
import { REVIEW_PAGE } from "@/lib/review";

export type SavedHighlight = { id: number; start: number; end: number; quote: string; note: string | null };

const MAX_QUOTE = 2000;

// Where a selection sits in this block's text, counted in characters from its start.
function offsetsOf(root: HTMLElement, range: Range) {
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const quote = range.toString();
  return { start, end: start + quote.length, quote };
}

// Wraps a saved passage in <mark> tags. If the text has changed since the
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
    if (from < to && !n.parentElement?.closest("math, svg, mark[data-hl]")) hits.push({ node: n, from: from - pos, to: to - pos });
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

// One lesson's part of a chapter review. Selecting text offers "Highlight"; the
// highlight is saved against the lesson and shows up on the Student Notes page.
export default function ReviewText(props: { lessonId: number; html: string; highlights: SavedHighlight[] }) {
  const { lessonId, html } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [notes, setNotes] = useState(() => new Map(props.highlights.map((h) => [h.id, h])));
  // A fresh selection waiting for "Highlight", and the highlight whose note is open.
  const [pending, setPending] = useState<{ start: number; end: number; quote: string; x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<{ id: number; x: number; y: number } | null>(null);
  const [draft, setDraft] = useState("");

  // Kept in a memo so React never re-creates the text and wipes the highlights.
  const body = useMemo(() => <div ref={text} className="lesson review-text" dangerouslySetInnerHTML={{ __html: html }} />, [html]);

  useEffect(() => {
    const root = text.current;
    if (!root) return;
    for (const h of props.highlights) paint(root, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  const under = (rect: DOMRect) => {
    const box = wrap.current!.getBoundingClientRect();
    const x = Math.min(Math.max(rect.left + rect.width / 2 - box.left, 150), Math.max(box.width - 150, 150));
    return { x, y: rect.bottom - box.top + 8 };
  };

  useEffect(() => {
    const root = text.current;
    if (!root) return;
    const onSelect = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return setPending(null);
      const range = sel.getRangeAt(0);
      // A selection that starts or ends outside this lesson's block belongs to no one block.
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
    const root = text.current;
    if (!pending || !root) return;
    const { start, end, quote, x, y } = pending;
    setPending(null);
    window.getSelection()?.removeAllRanges();
    if ([...notes.values()].some((h) => h.start === start && h.end === end)) return toast("That passage is already highlighted");
    const saved = await saveHighlight({ lessonId, page: REVIEW_PAGE, start, end, quote });
    if (!saved.ok) return toast(saved.reason === "signed-out" ? "Sign in to save highlights" : "That selection could not be saved");
    const h: SavedHighlight = { id: saved.id, start, end, quote, note: null };
    paint(root, h);
    setNotes((m) => new Map(m).set(h.id, h));
    if (withNote) {
      setDraft("");
      setEditing({ id: h.id, x, y });
    } else toast("Highlight saved to Student Notes");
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
    text.current?.querySelectorAll(`mark[data-hl="${id}"]`).forEach((mk) => mk.classList.toggle("has-note", !!note));
    toast(note ? "Note saved" : "Note cleared");
  }

  async function removeHighlight() {
    if (!editing) return;
    const { id } = editing;
    setEditing(null);
    const done = await deleteHighlight(id);
    if (!done.ok) return toast("The highlight could not be removed");
    if (text.current) unpaint(text.current, id);
    setNotes((m) => {
      const next = new Map(m);
      next.delete(id);
      return next;
    });
    toast("Highlight removed");
  }

  return (
    <div ref={wrap} className="relative">
      {body}
      {pending && (
        <div className="ui-pop" style={{ left: pending.x, top: pending.y }} onMouseUp={(e) => e.stopPropagation()}>
          <button type="button" className="ui-tool" onClick={() => addHighlight(false)}>Highlight</button>
          <button type="button" className="ui-tool" onClick={() => addHighlight(true)}>Highlight + note</button>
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
            <button type="button" className="ui-btn text-sm" onClick={saveNote}>Save note</button>
            <button type="button" className="ui-tool" onClick={removeHighlight}>Remove highlight</button>
            <button type="button" className="ui-tool ml-auto" onClick={() => setEditing(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
