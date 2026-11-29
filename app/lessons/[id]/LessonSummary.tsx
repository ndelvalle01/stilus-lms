type Summary = { source: string; lead: string; points: string[]; minutes: number };

const CARD = "ui-card";

export default function LessonSummary(props: { summary: unknown; pages: number; badge: string }) {
  const s = props.summary as Summary | null;
  if (!s) return null;
  const isExtract = s.source === "extract";

  return (
    <section aria-label="Lesson summary" className={`${CARD} p-4`}>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${props.badge}`}>Summary</span>
      <p className="mt-2 font-semibold leading-snug">
        {isExtract ? "At a glance" : "Learning objectives"}
      </p>
      {s.lead && <p className="mt-2 text-sm">{s.lead}</p>}
      {s.points.length > 0 && (
        <>
          {isExtract && (
            <p className="ui-label mt-3">Topics</p>
          )}
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {s.points.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 text-xs text-muted">
        {props.pages} {props.pages === 1 ? "page" : "pages"} · about {s.minutes} min read
      </p>
    </section>
  );
}
