// Assignments: written work a teacher sets in a classroom from one lesson of
// the course, for all or some of its students. Each has an opens and a due
// time; late work is accepted and marked late. The teacher grades each piece
// as a percent, and that grade counts in the classroom gradebook by the
// assignment's weight.

export const MAX_TITLE = 160;
export const MAX_INSTRUCTIONS = 8000;
export const MAX_ANSWER = 20000;
export const MAX_FEEDBACK = 4000;

const two = (n: number) => String(n).padStart(2, "0");

// A date and time typed into a form ("2027-01-11T17:00") in the server's own
// time zone, or null when it is not a real moment.
export function parseMoment(value: unknown): Date | null {
  const text = String(value ?? "");
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(text);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  const real = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && date.getHours() === h && date.getMinutes() === mi;
  return real ? date : null;
}

// The value a date-and-time form field shows, in the server's time zone.
export const momentInput = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;

// A date and time as shown on pages: "2027-01-11 17:00", in the server's time zone.
export const momentText = (date: Date) => momentInput(date).replace("T", " ");

type Timed = { opensAt: Date; dueAt: Date };
type Work = { submittedAt: Date | null; score: number | null };

export const isLate = (a: Timed, w: Work) => w.submittedAt !== null && w.submittedAt.getTime() > a.dueAt.getTime();

export type WorkState = "graded" | "handed-in" | "overdue" | "open" | "not-open";

// Where one student's copy of an assignment stands.
export function workState(a: Timed, w: Work, now = new Date()): WorkState {
  if (w.score !== null) return "graded";
  if (w.submittedAt !== null) return "handed-in";
  if (now.getTime() < a.opensAt.getTime()) return "not-open";
  return now.getTime() > a.dueAt.getTime() ? "overdue" : "open";
}

export function workLabel(a: Timed, w: Work, now = new Date()) {
  const late = isLate(a, w) ? ", late" : "";
  switch (workState(a, w, now)) {
    case "graded":
      return `Graded ${Math.round(w.score ?? 0)}%${late}`;
    case "handed-in":
      return `Handed in${late}`;
    case "overdue":
      return "Overdue";
    case "not-open":
      return "Not open yet";
    default:
      return "Not handed in";
  }
}

// How long until the due time, or how long ago it passed, in plain words.
export function dueText(dueAt: Date, now = new Date()) {
  const ms = dueAt.getTime() - now.getTime();
  const hours = Math.abs(ms) / 3_600_000;
  const amount = hours < 1 ? "less than an hour" : hours < 48 ? `${Math.round(hours)} ${Math.round(hours) === 1 ? "hour" : "hours"}` : `${Math.round(hours / 24)} days`;
  return ms >= 0 ? `due in ${amount}` : `due ${amount} ago`;
}
