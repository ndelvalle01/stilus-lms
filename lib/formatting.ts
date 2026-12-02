// Light formatting for forum posts and announcements. People type plain text
// with a few marks, which the toolbar above the box inserts for them:
//
//   **bold**   *italic*   `code`   [words](https://link)
//   - a bulleted line      1. a numbered line      > a quoted line
//
// The text is escaped first and only these marks become HTML, so nothing a
// person types can ever run as a script. Text with no marks reads as it did before.
// This file is used by the server and by the preview in the browser.

// Quotation marks are left as typed: the text only ever lands between tags, and a web address stops at one.
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Marks inside one line. Runs on text that is already escaped.
function inline(text: string) {
  const kept: string[] = [];
  const keep = (html: string) => `\u0000${kept.push(html) - 1}\u0000`;
  let out = text
    // Code first, so marks inside it are left alone.
    .replace(/`([^`\n]+)`/g, (_, code) => keep(`<code>${code}</code>`))
    // [words](address): only ordinary web addresses become links.
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)"]+)\)/g, (_, words, href) => keep(`<a href="${href}" target="_blank" rel="noopener noreferrer">${words}</a>`))
    // A bare web address.
    .replace(/(^|[\s(])(https?:\/\/[^\s<"]*[^\s<".,;:!?)])/g, (_, before, href) => `${before}${keep(`<a href="${href}" target="_blank" rel="noopener noreferrer">${href}</a>`)}`)
    // A mark must hug its words, so "2 * 3 * 4" stays as typed.
    .replace(/\*\*(\S(?:[^\n]*?\S)?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*(\S(?:[^*\n]*\S)?)\*(?![*\w])/g, "$1<em>$2</em>");
  // eslint-disable-next-line no-control-regex
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
  return out;
}

const BULLET = /^\s*[-•]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^\s*&gt;\s?(.*)$/;

// Typed text as safe HTML.
export function formatText(raw: string): string {
  const lines = escape(raw.replace(/\r\n/g, "\n")).split("\n");
  const html: string[] = [];
  let i = 0;
  const run = (pattern: RegExp) => {
    const items: string[] = [];
    while (i < lines.length && pattern.test(lines[i])) items.push(inline(lines[i++].match(pattern)![1]));
    return items;
  };
  while (i < lines.length) {
    if (lines[i].trim() === "") {
      i++;
    } else if (BULLET.test(lines[i])) {
      html.push(`<ul>${run(BULLET).map((x) => `<li>${x}</li>`).join("")}</ul>`);
    } else if (NUMBER.test(lines[i])) {
      html.push(`<ol>${run(NUMBER).map((x) => `<li>${x}</li>`).join("")}</ol>`);
    } else if (QUOTE.test(lines[i])) {
      html.push(`<blockquote>${run(QUOTE).join("<br>")}</blockquote>`);
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() !== "" && !BULLET.test(lines[i]) && !NUMBER.test(lines[i]) && !QUOTE.test(lines[i])) para.push(inline(lines[i++]));
      html.push(`<p>${para.join("<br>")}</p>`);
    }
  }
  return html.join("");
}
