// Critical path method (CPM) for a course.
//
// Activities and what each one waits for:
//   Read chapter k   waits for Read chapter k-1   (chapters are read in order)
//   Exam for k       waits for Read chapter k     (an exam follows its chapter)
//   Course complete  waits for the last chapter and every exam
//
// The forward pass gives each activity its earliest start and finish (ES, EF);
// the backward pass gives its latest start and finish (LS, LF) that still end
// the course on time. Float = LS - ES. Activities with no float form the
// critical path: delay one of them and the whole course finishes later.

export type Activity = {
  id: string;
  kind: "read" | "exam";
  chapter: number; // chapter position in the book
  label: string;
  hours: number; // duration
  after: string[]; // ids of the activities this one waits for
};

export type Scheduled = Activity & {
  es: number;
  ef: number;
  ls: number;
  lf: number;
  float: number;
  critical: boolean;
};

const EPSILON = 1e-6;

// Activities must be listed so that each comes after everything it waits for.
export function schedule(activities: Activity[]): { nodes: Scheduled[]; total: number } {
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const a of activities) {
    const start = Math.max(0, ...a.after.map((id) => ef.get(id) ?? 0));
    es.set(a.id, start);
    ef.set(a.id, start + a.hours);
  }
  const total = Math.max(0, ...ef.values());

  // What waits for each activity. An activity nothing waits for must end by the course's end.
  const next = new Map<string, string[]>();
  for (const a of activities) for (const id of a.after) next.set(id, [...(next.get(id) ?? []), a.id]);
  const ls = new Map<string, number>();
  const lf = new Map<string, number>();
  for (const a of [...activities].reverse()) {
    const finish = Math.min(total, ...(next.get(a.id) ?? []).map((id) => ls.get(id) ?? total));
    lf.set(a.id, finish);
    ls.set(a.id, finish - a.hours);
  }

  const nodes = activities.map((a) => {
    const float = Math.max(0, ls.get(a.id)! - es.get(a.id)!);
    return {
      ...a,
      es: es.get(a.id)!,
      ef: ef.get(a.id)!,
      ls: ls.get(a.id)!,
      lf: lf.get(a.id)!,
      float,
      critical: float < EPSILON,
    };
  });
  return { nodes, total };
}

const WORDS_PER_MINUTE = 200; // a careful study-reading pace
const CHARS_PER_WORD = 6; // five letters and a space
const MINUTES_PER_QUESTION = 1.5;
const FALLBACK_LESSON_MINUTES = 15; // when a lesson's length is not known

// Study hours to read a chapter, from the length of its lessons' text.
export function readingHours(chars: number, lessons: number) {
  const minutes = chars > 0 ? chars / CHARS_PER_WORD / WORDS_PER_MINUTE : lessons * FALLBACK_LESSON_MINUTES;
  return Math.max(0.1, Math.round((minutes / 60) * 10) / 10);
}

// Hours for an exam: its time limit, or a minute and a half per question.
export function examHours(timeLimitMinutes: number | null, questions: number) {
  const minutes = timeLimitMinutes ?? questions * MINUTES_PER_QUESTION;
  return Math.max(0.1, Math.round((minutes / 60) * 10) / 10);
}
