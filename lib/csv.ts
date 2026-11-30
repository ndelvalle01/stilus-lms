// Reading and writing CSV files: grade exports and roster imports.

// A CSV cell: quoted when it holds a comma, quote or line break. A leading
// = + - or @ is prefixed with ' so a spreadsheet never runs it as a formula.
export function csvCell(value: string | number | null) {
  if (value === null) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text) && typeof value === "string") text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvText = (lines: (string | number | null)[][]) =>
  lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";

// Splits CSV text into rows of cells. Handles quoted cells, doubled quotes, and
// commas, semicolons or tabs between cells (whichever the first line uses).
export function parseCsv(text: string): string[][] {
  const body = text.replace(/^﻿/, "");
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const sep = [",", ";", "\t"].reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}

export type RosterLine = { line: number; name: string; email: string };

// Reads a roster: one student per line with a name and an email address. A
// header line naming the columns is optional; without one, the email is the
// cell that holds an @ and the name is the rest. "Last, First" columns are joined.
export function parseRoster(text: string): { students: RosterLine[]; problems: string[] } {
  const rows = parseCsv(text);
  const problems: string[] = [];
  const students: RosterLine[] = [];
  if (rows.length === 0) return { students, problems: ["The file is empty."] };

  const head = rows[0].map((c) => c.toLowerCase());
  const hasHeader = !rows[0].some((c) => c.includes("@"));
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.replace(/[^a-z]/g, "") === n));
  const emailCol = hasHeader ? col("email", "emailaddress", "e-mail") : -1;
  const nameCol = hasHeader ? col("name", "fullname", "student", "studentname") : -1;
  const firstCol = hasHeader ? col("first", "firstname", "givenname") : -1;
  const lastCol = hasHeader ? col("last", "lastname", "surname", "familyname") : -1;
  if (hasHeader && emailCol < 0) return { students, problems: ['The first line names the columns but none is called "email".'] };

  const seen = new Set<string>();
  rows.slice(hasHeader ? 1 : 0).forEach((cells, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const at = hasHeader ? emailCol : cells.findIndex((c) => c.includes("@"));
    const email = (cells[at] ?? "").toLowerCase();
    let name: string;
    if (nameCol >= 0) name = cells[nameCol] ?? "";
    else if (firstCol >= 0 || lastCol >= 0) name = [cells[firstCol] ?? "", cells[lastCol] ?? ""].join(" ");
    else name = cells.filter((_, j) => j !== at).join(" ");
    name = name.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) problems.push(`Line ${line}: "${cells[at] ?? ""}" is not an email address.`);
    else if (!name) problems.push(`Line ${line}: no name for ${email}.`);
    else if (seen.has(email)) problems.push(`Line ${line}: ${email} appears more than once; the first one was used.`);
    else {
      seen.add(email);
      students.push({ line, name, email });
    }
  });
  return { students, problems };
}
