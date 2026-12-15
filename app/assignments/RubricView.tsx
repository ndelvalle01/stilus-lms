import { maxPoints, pointsText } from "@/lib/rubrics";

export type RubricCriterionView = {
  id: number;
  title: string;
  description: string;
  levels: { id: number; label: string; description: string; points: number }[];
};

export type RubricPick = { criterionId: number; levelId: number; comment: string | null };

type Props = {
  criteria: RubricCriterionView[];
  // The levels picked when one student's work was graded; leave out to show the rubric alone.
  picks?: RubricPick[];
  caption?: string;
};

// An assignment's rubric as a table: one row per criterion, its levels side by
// side, best first as the teacher wrote them. With picks, the level given for
// each criterion is marked and its comment shown under the row.
export default function RubricView({ criteria, picks, caption }: Props) {
  const picked = new Map((picks ?? []).map((p) => [p.criterionId, p]));
  const most = maxPoints(criteria);
  const earned = picks
    ? criteria.reduce((sum, c) => sum + (c.levels.find((l) => l.id === picked.get(c.id)?.levelId)?.points ?? 0), 0)
    : null;
  return (
    <div className="overflow-x-auto">
      <table className="ui-table ui-matrix w-full text-sm">
        {caption && <caption className="mb-2 text-left text-sm text-muted">{caption}</caption>}
        <thead>
          <tr>
            <th scope="col">Criterion</th>
            <th scope="col">Levels</th>
            <th scope="col" className="text-right">{picks ? "Points" : "Up to"}</th>
          </tr>
        </thead>
        <tbody>
          {criteria.map((c) => {
            const pick = picked.get(c.id);
            const best = Math.max(0, ...c.levels.map((l) => l.points));
            const got = c.levels.find((l) => l.id === pick?.levelId);
            return (
              <tr key={c.id}>
                <th scope="row" className="min-w-40">
                  {c.title}
                  {c.description && <span className="mt-1 block text-xs font-normal text-muted">{c.description}</span>}
                </th>
                <td>
                  <ul className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
                    {c.levels.map((l) => {
                      const chosen = got?.id === l.id;
                      return (
                        <li
                          key={l.id}
                          className={`ui-choice px-3 py-2 ${chosen ? "border-accent bg-accent-soft font-semibold" : picks ? "opacity-60" : ""}`}
                        >
                          <span className="block">
                            {l.label} <span className="text-xs text-muted">· {pointsText(l.points)} pt</span>
                            {chosen && <span className="sr-only"> (given)</span>}
                          </span>
                          {l.description && <span className="mt-1 block text-xs font-normal text-muted">{l.description}</span>}
                        </li>
                      );
                    })}
                  </ul>
                  {pick?.comment && <p className="mt-2 text-xs"><span className="font-semibold">Comment:</span> {pick.comment}</p>}
                </td>
                <td className="text-right whitespace-nowrap">
                  {picks ? (got ? `${pointsText(got.points)} / ${pointsText(best)}` : "—") : pointsText(best)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2} className="text-right">Total</th>
            <td className="text-right font-semibold whitespace-nowrap">
              {earned !== null ? `${pointsText(earned)} / ${pointsText(most)}` : pointsText(most)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
