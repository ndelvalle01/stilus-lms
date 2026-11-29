import type { KeyTerm } from "@/lib/keyterms";

const CARD = "ui-card";
const TERMS_SHOWN = 6;

type Row = { label: string; value: string; percent?: number; href?: string; link?: string };

// "Your progress": where the learner stands on this lesson and its chapter.
export function StatusCard(props: { badge: string; signedIn: boolean; rows: Row[]; next: { label: string; href: string } | null }) {
  const { badge, signedIn, rows, next } = props;
  return (
    <section aria-label="Your progress" className={`${CARD} p-4`}>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>Your progress</span>
      {signedIn ? (
        <dl className="mt-3 space-y-3 text-sm">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">{r.label}</dt>
                <dd className="text-right font-semibold">{r.value}</dd>
              </div>
              {r.percent !== undefined && (
                <div className="ui-progress mt-1.5" aria-hidden="true">
                  <i style={{ width: `${r.percent}%` }} />
                </div>
              )}
              {r.href && (
                <a className="ui-link mt-1 inline-block text-xs" href={r.href}>
                  {r.link} →
                </a>
              )}
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm">
          <a className="ui-link" href="/login">
            Sign in
          </a>{" "}
          to track your reading, practice and exam scores.
        </p>
      )}
      {next && (
        <a className="ui-rail-next mt-4 block" href={next.href}>
          <span className="block text-xs text-muted">Next up</span>
          <span className="block font-semibold leading-snug">{next.label} →</span>
        </a>
      )}
    </section>
  );
}

function Term({ t }: { t: KeyTerm }) {
  return (
    <div>
      <dt className="font-semibold" dangerouslySetInnerHTML={{ __html: t.term }} />
      <dd className="text-muted" dangerouslySetInnerHTML={{ __html: t.meaning }} />
    </div>
  );
}

// "Key terms": the book's glossary for this lesson.
export function KeyTermsCard({ terms, badge }: { terms: KeyTerm[]; badge: string }) {
  if (terms.length === 0) return null;
  const first = terms.slice(0, TERMS_SHOWN);
  const rest = terms.slice(TERMS_SHOWN);
  return (
    <section aria-label="Key terms" className={`${CARD} p-4`}>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>Key terms</span>
      <dl className="ui-terms mt-3 space-y-3 text-sm">
        {first.map((t, i) => (
          <Term key={i} t={t} />
        ))}
      </dl>
      {rest.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="ui-link cursor-pointer text-xs">
            Show {rest.length} more {rest.length === 1 ? "term" : "terms"}
          </summary>
          <dl className="ui-terms mt-3 space-y-3">
            {rest.map((t, i) => (
              <Term key={i} t={t} />
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}
