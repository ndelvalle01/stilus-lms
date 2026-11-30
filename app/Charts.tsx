// Charts for the grade pages, drawn on the server as plain SVG and HTML so they
// need no script and follow whichever theme is active. Each mark carries a
// title, so hovering it gives its exact value; the gradebook is the table view.

const BUCKETS = 10;

// How many students fall in each ten-point band of grades, as columns.
export function GradeHistogram({ grades, passMark, noun = "student" }: { grades: number[]; passMark: number; noun?: string }) {
  const counts = Array.from({ length: BUCKETS }, () => 0);
  for (const g of grades) counts[Math.min(BUCKETS - 1, Math.max(0, Math.floor(g / 10)))]++;
  const top = Math.max(1, ...counts);
  const step = top <= 5 ? 1 : top <= 10 ? 2 : top <= 25 ? 5 : top <= 50 ? 10 : Math.ceil(top / 5 / 10) * 10;
  const yMax = Math.ceil(top / step) * step;
  const W = 640, H = 250, left = 34, right = 12, topPad = 26, bottom = 34;
  const plotW = W - left - right, plotH = H - topPad - bottom;
  const slot = plotW / BUCKETS;
  const barW = 24;
  const y = (n: number) => topPad + plotH - (n / yMax) * plotH;
  const passX = left + (Math.min(100, passMark) / 100) * plotW;
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);
  const band = (i: number) => (i === BUCKETS - 1 ? "90–100%" : `${i * 10}–${i * 10 + 9}%`);
  const summary = counts.map((c, i) => `${band(i)}: ${c}`).join(", ");

  return (
    <svg className="ch-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Grades by ten-point band. ${summary}. Pass mark ${passMark}%.`}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="ch-grid" x1={left} x2={W - right} y1={y(t)} y2={y(t)} />
          <text x={left - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {counts.map((c, i) => {
        const x = left + i * slot + (slot - barW) / 2;
        const h = (c / yMax) * plotH;
        return (
          <g key={i}>
            {c > 0 && (
              <>
                <path
                  className="ch-col"
                  d={`M${x},${y(0)} V${y(c) + Math.min(4, h)} Q${x},${y(c)} ${x + 4},${y(c)} H${x + barW - 4} Q${x + barW},${y(c)} ${x + barW},${y(c) + Math.min(4, h)} V${y(0)} Z`}
                >
                  <title>{`${band(i)}: ${c} ${c === 1 ? noun : `${noun}s`}`}</title>
                </path>
                <text className="ch-value" x={x + barW / 2} y={y(c) - 5} textAnchor="middle">{c}</text>
              </>
            )}
            <text x={left + i * slot} y={H - bottom + 16} textAnchor="middle">{i * 10}</text>
          </g>
        );
      })}
      <text x={left + plotW} y={H - bottom + 16} textAnchor="middle">100</text>
      <line className="ch-axis" x1={left} x2={W - right} y1={y(0)} y2={y(0)} />
      <line className="ch-ref" x1={passX} x2={passX} y1={topPad - 8} y2={y(0)} />
      <text className="ch-value" x={passX + (passMark > 80 ? -6 : 6)} y={topPad - 12} textAnchor={passMark > 80 ? "end" : "start"}>
        Pass mark {passMark}%
      </text>
      <text x={left + plotW / 2} y={H - 2} textAnchor="middle">Grade (%)</text>
    </svg>
  );
}

export type BarRow = {
  key: string | number;
  label: string;
  sub?: string;
  value: number | null; // 0 to 100
  compare?: number | null; // a second bar under the first, 0 to 100
  note?: string; // shown in place of a missing value
  href?: string;
};

// One horizontal bar per row on a shared 0–100% scale, with an optional
// reference line across all rows and an optional second, grey bar per row.
export function BarList(props: {
  rows: BarRow[];
  label: string; // what the list shows, for screen readers
  mark?: { value: number; label: string };
  series?: [string, string]; // names of the main and the comparison bar; needed when rows have compare
}) {
  const { rows, label, mark, series } = props;
  const pct = (n: number) => `${Math.min(100, Math.max(0, n))}%`;
  const text = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);
  return (
    <div className="ch-list" role="group" aria-label={label}>
      {(series || mark) && (
        <p className="ch-key">
          {series && (
            <>
              <span><i className="ch-swatch" />{series[0]}</span>
              <span><i className="ch-swatch alt" />{series[1]}</span>
            </>
          )}
          {mark && <span><i className="ch-swatch line" />{mark.label}</span>}
        </p>
      )}
      {rows.map((r) => (
        <div key={r.key} className="ch-row">
          <div className="min-w-0">
            {r.href ? <a className="ui-link" href={r.href}>{r.label}</a> : <span className="font-semibold">{r.label}</span>}
            {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
          </div>
          <div className="ch-tracks">
            <div className="ch-track" title={`${r.label}: ${series ? `${series[0]} ` : ""}${text(r.value)}`}>
              {r.value !== null && r.value > 0 && <i className="ch-fill" style={{ width: pct(r.value) }} />}
            </div>
            {series && (
              <div className="ch-track" title={`${r.label}: ${series[1]} ${text(r.compare ?? null)}`}>
                {r.compare != null && r.compare > 0 && <i className="ch-fill alt" style={{ width: pct(r.compare) }} />}
              </div>
            )}
            {mark && <i className="ch-mark" style={{ left: pct(mark.value) }} aria-hidden="true" />}
          </div>
          <div className="text-right tabular-nums">
            {r.value === null ? <span className="text-muted">{r.note ?? "—"}</span> : <strong>{text(r.value)}</strong>}
            {series && <span className="block text-xs text-muted">{text(r.compare ?? null)}</span>}
          </div>
        </div>
      ))}
      <div className="ch-row ch-scale" aria-hidden="true">
        <div />
        <div className="flex justify-between"><span>0%</span><span>50%</span><span>100%</span></div>
        <div />
      </div>
    </div>
  );
}
