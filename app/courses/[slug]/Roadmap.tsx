import type { Scheduled } from "@/lib/cpm";

// One activity as the chart draws it: its schedule plus the learner's progress on it.
export type RoadmapNode = Scheduled & {
  title: string; // chapter title
  detail: string; // "3 of 5 lessons", "best 80%", "not taken"
  state: "done" | "started" | "todo";
  href: string;
};

type Props = { nodes: RoadmapNode[]; total: number; hereId: string | null };

// Layout, in SVG units. The chart is a grid: each chapter is a column with its
// "Read" box on top and its "Exam" box underneath; columns wrap into bands.
const COLS = 4;
const W = 200; // box width
const H = 80; // box height
const STRIP = 20; // height of the top and bottom number strips
const GAP_X = 44; // between columns
const GAP_Y = 30; // between a Read box and its Exam box
const BAND_GAP = 60; // between bands
const M = 40; // margin
const R = H / 2; // corner radius: half the height, which makes each box a pill
const NUDGE = 8; // the corner figures sit this far in from where a square box would put them
const WIDTH = 2 * M + COLS * W + (COLS - 1) * GAP_X;

const hours = (n: number) => (Math.abs(n) < 0.05 ? 0 : n).toFixed(1); // never "-0.0"
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

// A pill-shaped box in the standard activity-on-node form:
//   ES | duration | EF
//        name
//   LS |  float   | LF
function Box({ n, x, y, here, word }: { n: RoadmapNode; x: number; y: number; here: boolean; word: string }) {
  const third = W / 3;
  const top = y + 14;
  const bottom = y + H - 6;
  const mark = n.state === "done" ? "✓ " : "";
  return (
    <a href={n.href}>
      <title>
        {`${word} ${n.chapter} ${n.kind === "read" ? "reading" : "exam"}: ${n.title}. ${n.detail}. ` +
          `${hours(n.hours)} hours. Earliest start ${hours(n.es)}, earliest finish ${hours(n.ef)}, ` +
          `latest start ${hours(n.ls)}, latest finish ${hours(n.lf)}, float ${hours(n.float)}.` +
          (n.critical ? " On the critical path." : "")}
      </title>
      <clipPath id={`rm-clip-${n.id}`}>
        <rect x={x} y={y} width={W} height={H} rx={R} />
      </clipPath>
      <rect x={x} y={y} width={W} height={H} rx={R} className={`rm-box rm-${n.state} ${n.critical ? "rm-critical" : ""}`} />
      <path
        className="rm-rule"
        clipPath={`url(#rm-clip-${n.id})`}
        d={`M${x} ${y + STRIP}H${x + W}M${x} ${y + H - STRIP}H${x + W}` +
          `M${x + third} ${y}V${y + STRIP}M${x + 2 * third} ${y}V${y + STRIP}` +
          `M${x + third} ${y + H - STRIP}V${y + H}M${x + 2 * third} ${y + H - STRIP}V${y + H}`}
      />
      <text className="rm-num" textAnchor="middle">
        <tspan x={x + third / 2 + NUDGE} y={top}>{hours(n.es)}</tspan>
        <tspan x={x + W / 2} y={top} className="rm-strong">{hours(n.hours)}</tspan>
        <tspan x={x + W - third / 2 - NUDGE} y={top}>{hours(n.ef)}</tspan>
        <tspan x={x + third / 2 + NUDGE} y={bottom}>{hours(n.ls)}</tspan>
        <tspan x={x + W / 2} y={bottom} className={n.critical ? "rm-strong rm-red" : "rm-strong"}>{hours(n.float)}</tspan>
        <tspan x={x + W - third / 2 - NUDGE} y={bottom}>{hours(n.lf)}</tspan>
      </text>
      <text x={x + W / 2} y={y + STRIP + 16} textAnchor="middle" className="rm-name">
        {mark}{word === "Chapter" ? "Ch" : word} {n.chapter} · {n.kind === "read" ? "Read" : "Exam"} · {n.detail}
      </text>
      <text x={x + W / 2} y={y + STRIP + 31} textAnchor="middle" className="rm-title">
        {clip(n.title, 32)}
      </text>
      {here && (
        <g>
          <rect x={x + W / 2 - 46} y={y - 20} width={92} height={16} rx={8} className="rm-here" />
          <text x={x + W / 2} y={y - 8.5} textAnchor="middle" className="rm-here-text">You are here</text>
        </g>
      )}
    </a>
  );
}

function Pill({ x, y, label, done }: { x: number; y: number; label: string; done?: boolean }) {
  return (
    <g>
      <rect x={x + 30} y={y + 20} width={W - 60} height={H - 40} rx={(H - 40) / 2} className={`rm-pill ${done ? "rm-done" : ""}`} />
      <text x={x + W / 2} y={y + H / 2 + 4} textAnchor="middle" className="rm-name">{label}</text>
    </g>
  );
}

// The course as a critical path network diagram.
export default function Roadmap({ nodes, total, hereId, word = "Chapter" }: Props & { word?: string }) {
  const reads = nodes.filter((n) => n.kind === "read");
  const examOf = new Map(nodes.filter((n) => n.kind === "exam").map((n) => [n.chapter, n]));
  // Cells in order: Start, one per chapter, Finish.
  const cells = reads.length + 2;
  const bands = Math.ceil(cells / COLS);
  // A band is two boxes tall only if one of its chapters has an exam.
  const tall = Array.from({ length: bands }, (_, b) =>
    reads.some((r, k) => Math.floor((k + 1) / COLS) === b && examOf.has(r.chapter))
  );
  const bandHeight = (b: number) => H + (tall[b] ? GAP_Y + H : 0);
  const tops: number[] = [];
  for (let b = 0, y = M; b < bands; y += bandHeight(b) + BAND_GAP, b++) tops.push(y);
  const height = tops[bands - 1] + bandHeight(bands - 1) + M;
  const at = (i: number) => ({ x: M + (i % COLS) * (W + GAP_X), y: tops[Math.floor(i / COLS)] });
  const allDone = nodes.every((n) => n.state === "done");

  // The line from one cell to the next: straight across, or down to the next band.
  const link = (i: number, inset: [number, number]) => {
    const a = at(i);
    const b = at(i + 1);
    const y1 = a.y + H / 2;
    const y2 = b.y + H / 2;
    const from = a.x + W - inset[0];
    const to = b.x + inset[1];
    if (a.y === b.y) return `M${from} ${y1}H${to - 2}`;
    const between = b.y - BAND_GAP / 2;
    return `M${from} ${y1}H${a.x + W + 18}V${between}H${M - 18}V${y2}H${to - 2}`;
  };
  // A pill (Start, Finish) is narrower than a box, so lines stop 30 units short of its cell edge.
  const inset = (i: number): number => (i === 0 || i === cells - 1 ? 30 : 0);

  return (
    <div className="rm-wrap">
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        width={WIDTH}
        height={height}
        role="img"
        aria-label={`Critical path network diagram: ${reads.length} chapters, ${hours(total)} hours on the critical path. The same information is in the table below the chart.`}
        className="rm-svg"
      >
        <defs>
          <marker id="rm-arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="rm-head-red" />
          </marker>
          <marker id="rm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className="rm-head" />
          </marker>
        </defs>

        {/* The reading chain, Start to Finish: the spine of the course */}
        {Array.from({ length: cells - 1 }, (_, i) => (
          <path key={`l${i}`} d={link(i, [inset(i), inset(i + 1)])} className="rm-line rm-line-red" markerEnd="url(#rm-arrow-red)" />
        ))}

        {/* Each exam hangs under its chapter and leads on to Finish */}
        {reads.map((r, k) => {
          const exam = examOf.get(r.chapter);
          if (!exam) return null;
          const { x, y } = at(k + 1);
          const ey = y + H + GAP_Y;
          const red = exam.critical;
          return (
            <g key={`e${r.id}`}>
              <path
                d={`M${x + W / 2} ${y + H}V${ey - 2}`}
                className={`rm-line ${red ? "rm-line-red" : ""}`}
                markerEnd={`url(#${red ? "rm-arrow-red" : "rm-arrow"})`}
              />
              <path
                d={`M${x + W} ${ey + H / 2}h20`}
                className={`rm-line ${red ? "rm-line-red" : "rm-line-dash"}`}
                markerEnd={`url(#${red ? "rm-arrow-red" : "rm-arrow"})`}
              />
              <text x={x + W + 24} y={ey + H / 2 + 3.5} className="rm-stub">F</text>
            </g>
          );
        })}

        <Pill {...at(0)} label="Start" done={nodes.some((n) => n.state !== "todo")} />
        {reads.map((r, k) => {
          const { x, y } = at(k + 1);
          const exam = examOf.get(r.chapter);
          return (
            <g key={r.id}>
              <Box word={word} n={r} x={x} y={y} here={r.id === hereId} />
              {exam && <Box word={word} n={exam} x={x} y={y + H + GAP_Y} here={exam.id === hereId} />}
            </g>
          );
        })}
        <Pill {...at(cells - 1)} label={`Course complete · ${hours(total)} h`} done={allDone} />
      </svg>
    </div>
  );
}

// The key to reading a box, and what the colours mean.
export function RoadmapLegend() {
  return (
    <div className="rm-legend">
      <svg viewBox="0 0 270 80" width="270" height="80" role="img" aria-label="How to read a box" className="rm-svg">
        <clipPath id="rm-clip-key">
          <rect x="1" y="1" width="268" height="78" rx="39" />
        </clipPath>
        <rect x="1" y="1" width="268" height="78" rx="39" className="rm-box rm-todo" />
        <path className="rm-rule" clipPath="url(#rm-clip-key)" d="M1 21H269M1 59H269M96 1V21M174 1V21M96 59V79M174 59V79" />
        <text className="rm-num" textAnchor="middle">
          <tspan x="58" y="15">Earliest start</tspan>
          <tspan x="135" y="15" className="rm-strong">Hours</tspan>
          <tspan x="213" y="15">Earliest finish</tspan>
          <tspan x="58" y="73">Latest start</tspan>
          <tspan x="135" y="73" className="rm-strong">Float</tspan>
          <tspan x="213" y="73">Latest finish</tspan>
        </text>
        <text x="135" y="44" textAnchor="middle" className="rm-name">Activity</text>
      </svg>
      <ul>
        <li><span className="rm-key rm-key-red" /> Critical path: no float. A delay here delays finishing the course.</li>
        <li><span className="rm-key rm-key-dash" /> Has float: can wait that many hours without delaying the finish. “F” leads to Course complete.</li>
        <li><span className="rm-key rm-key-done" /> Done <span className="rm-key rm-key-started ml-3" /> Started <span className="rm-key rm-key-todo ml-3" /> Not started</li>
        <li>All figures are study hours from the start of the course.</li>
      </ul>
    </div>
  );
}
