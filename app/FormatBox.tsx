"use client";

import { useRef, useState } from "react";
import { formatText } from "@/lib/formatting";

type Props = { name: string; label: string; rows?: number; maxLength?: number; required?: boolean; defaultValue?: string; hideLabel?: boolean };

type Tool = { id: string; face: string; title: string; className?: string } & (
  | { wrap: [string, string]; sample: string }
  | { line: (n: number) => string; sample: string }
  | { link: true }
);

const TOOLS: Tool[] = [
  { id: "bold", face: "B", title: "Bold", className: "font-bold", wrap: ["**", "**"], sample: "bold text" },
  { id: "italic", face: "I", title: "Italic", className: "italic", wrap: ["*", "*"], sample: "italic text" },
  { id: "bullets", face: "• List", title: "Bulleted list", line: () => "- ", sample: "list item" },
  { id: "numbers", face: "1. List", title: "Numbered list", line: (n) => `${n}. `, sample: "list item" },
  { id: "quote", face: "❝ Quote", title: "Quote", line: () => "> ", sample: "quoted text" },
  { id: "link", face: "Link", title: "Link", link: true },
  { id: "code", face: "</>", title: "Code", className: "font-mono", wrap: ["`", "`"], sample: "code" },
];

// A text box with a formatting toolbar and a preview. The buttons put simple
// marks around the selected text; the preview shows the post as others will see it.
export default function FormatBox({ name, label, rows = 5, maxLength, required, defaultValue = "", hideLabel }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(defaultValue);
  const [preview, setPreview] = useState(false);

  // Replaces the selection and leaves the new text selected, so a second click or typing carries on from it.
  function put(start: number, end: number, insert: string, selectFrom: number, selectTo: number) {
    const el = box.current;
    if (!el) return;
    const next = el.value.slice(0, start) + insert + el.value.slice(end);
    setText(maxLength ? next.slice(0, maxLength) : next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + selectFrom, start + selectTo);
    });
  }

  function apply(tool: Tool) {
    const el = box.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const chosen = value.slice(s, e);
    if ("wrap" in tool) {
      const [a, b] = tool.wrap;
      const inner = chosen || tool.sample;
      put(s, e, a + inner + b, a.length, a.length + inner.length);
    } else if ("line" in tool) {
      // Whole lines: every line the selection touches gets the mark.
      const from = value.lastIndexOf("\n", s - 1) + 1;
      const to = value.indexOf("\n", e) === -1 ? value.length : value.indexOf("\n", e);
      const lines = (value.slice(from, to) || tool.sample).split("\n");
      const marked = lines.map((l, i) => tool.line(i + 1) + l.replace(/^\s*(?:[-•>]|\d+[.)])\s+/, "")).join("\n");
      put(from, to, marked, 0, marked.length);
    } else {
      const words = chosen || "link text";
      const insert = `[${words}](https://)`;
      // Leave the address selected, ready to paste over.
      put(s, e, insert, words.length + 3, insert.length - 1);
    }
  }

  return (
    <div className="format-box">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label htmlFor={`fb-${name}`} className={hideLabel ? "sr-only" : "ui-label"}>{label}</label>
        <div role="toolbar" aria-label="Formatting" className="format-bar">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" title={t.title} aria-label={t.title} className={t.className} disabled={preview} onClick={() => apply(t)}>
              {t.face}
            </button>
          ))}
          <button type="button" aria-pressed={preview} className="format-preview" onClick={() => setPreview(!preview)}>
            {preview ? "Edit" : "Preview"}
          </button>
        </div>
      </div>
      <textarea
        ref={box}
        id={`fb-${name}`}
        name={name}
        rows={rows}
        maxLength={maxLength}
        required={required}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`ui-input mt-1 ${preview ? "sr-only" : ""}`}
        tabIndex={preview ? -1 : undefined}
      />
      {preview && (
        <div className="format-shown ui-input mt-1" aria-live="polite">
          {text.trim() ? <div className="formatted" dangerouslySetInnerHTML={{ __html: formatText(text) }} /> : <p className="text-muted">Nothing to preview yet.</p>}
        </div>
      )}
    </div>
  );
}
