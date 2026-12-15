import { MAX_CRITERIA, MAX_CRITERION_TITLE, MAX_DESCRIPTION, MAX_LEVEL_LABEL, MAX_LEVELS, MAX_POINTS, maxPoints, pointsText } from "@/lib/rubrics";
import RubricView, { type RubricCriterionView } from "@/app/assignments/RubricView";
import { deleteCriterion, moveCriterion, saveCriterion } from "../actions";

type Props = {
  classroomId: number;
  assignmentId: number;
  criteria: RubricCriterionView[];
  mayEdit: boolean;
  locked: boolean;
};

// The scale a new criterion starts with; the teacher can change or clear any row.
const HINTS = [
  { label: "Excellent", points: 4 },
  { label: "Good", points: 3 },
  { label: "Fair", points: 2 },
  { label: "Needs work", points: 1 },
];

function Ids({ classroomId, assignmentId }: { classroomId: number; assignmentId: number }) {
  return (
    <>
      <input type="hidden" name="classroomId" value={classroomId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
    </>
  );
}

// The fields of one criterion, blank for a new one. Level rows left empty are skipped.
function CriterionFields({ criterion }: { criterion?: RubricCriterionView }) {
  const rows = Array.from({ length: MAX_LEVELS }, (_, n) => criterion?.levels[n]);
  return (
    <>
      <div className="grid gap-3 lg:grid-cols-2">
        <label className="block text-sm">
          <span className="ui-label">Criterion</span>
          <input
            name="title"
            required
            maxLength={MAX_CRITERION_TITLE}
            defaultValue={criterion?.title}
            placeholder="Accuracy"
            className="ui-input mt-1"
          />
        </label>
        <label className="block text-sm">
          <span className="ui-label">What it looks for (optional)</span>
          <input
            name="description"
            maxLength={MAX_DESCRIPTION}
            defaultValue={criterion?.description}
            placeholder="The answer is correct and complete."
            className="ui-input mt-1"
          />
        </label>
      </div>
      <fieldset className="mt-3">
        <legend className="ui-label">Levels, best first</legend>
        <div className="mt-1 space-y-2">
          {rows.map((level, n) => {
            const hint = criterion ? undefined : HINTS[n];
            return (
              <div key={n} className="grid gap-2 sm:grid-cols-[10rem_6rem_1fr]">
                <input
                  name={`level-${n}-label`}
                  maxLength={MAX_LEVEL_LABEL}
                  defaultValue={level?.label ?? hint?.label}
                  placeholder="Level name"
                  aria-label={`Level ${n + 1} name`}
                  className="ui-input"
                />
                <input
                  name={`level-${n}-points`}
                  type="number"
                  min={0}
                  max={MAX_POINTS}
                  step="any"
                  defaultValue={level?.points ?? hint?.points}
                  placeholder="Points"
                  aria-label={`Level ${n + 1} points`}
                  className="ui-input"
                />
                <input
                  name={`level-${n}-description`}
                  maxLength={MAX_DESCRIPTION}
                  defaultValue={level?.description}
                  placeholder="What work at this level looks like (optional)"
                  aria-label={`Level ${n + 1} description`}
                  className="ui-input"
                />
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted">
          Give each level a name and its points. Fill in 2 to {MAX_LEVELS} rows; empty rows are left out.
        </p>
      </fieldset>
    </>
  );
}

// An assignment's rubric on its teacher's page: the rubric itself, and while
// it can still change, the forms to add, change, reorder and remove criteria.
export default function RubricEditor({ classroomId, assignmentId, criteria, mayEdit, locked }: Props) {
  const ids = { classroomId, assignmentId };
  const canChange = mayEdit && !locked;
  return (
    <section id="rubric" aria-labelledby="rubric-heading" className="ui-card scroll-mt-24 p-6">
      <h2 id="rubric-heading" className="text-xl font-bold">Rubric</h2>
      {criteria.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          This assignment has no rubric, so each grade is typed as a percent.
          {canChange && " Add a criterion below to grade it with a rubric instead: you pick a level for each criterion, and the grade is the points earned as a percent of the most possible."}
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            Grades come from this rubric: the points earned as a percent of the {pointsText(maxPoints(criteria))}{" "}
            possible. Students see it with the assignment.
            {locked && " Work has been graded with it, so its criteria and points can no longer change."}
          </p>
          <div className="mt-4">
            <RubricView criteria={criteria} />
          </div>
        </>
      )}

      {mayEdit && criteria.length > 0 && (
        <div className="mt-6 space-y-3">
          {criteria.map((c, i) => (
            <details key={c.id} className="rounded border border-line p-3">
              <summary className="cursor-pointer text-sm font-semibold">
                {i + 1}. {c.title}
              </summary>
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={moveCriterion}>
                  <Ids {...ids} />
                  <input type="hidden" name="criterionId" value={c.id} />
                  <input type="hidden" name="direction" value="up" />
                  <button className="ui-btn-ghost" disabled={i === 0}>Move up</button>
                </form>
                <form action={moveCriterion}>
                  <Ids {...ids} />
                  <input type="hidden" name="criterionId" value={c.id} />
                  <input type="hidden" name="direction" value="down" />
                  <button className="ui-btn-ghost" disabled={i === criteria.length - 1}>Move down</button>
                </form>
                {canChange && (
                  <form action={deleteCriterion}>
                    <Ids {...ids} />
                    <input type="hidden" name="criterionId" value={c.id} />
                    <button className="ui-btn-ghost">Remove criterion</button>
                  </form>
                )}
              </div>
              {canChange && (
                <form action={saveCriterion} className="mt-3">
                  <Ids {...ids} />
                  <input type="hidden" name="criterionId" value={c.id} />
                  <CriterionFields criterion={c} />
                  <button className="ui-btn mt-3">Save criterion</button>
                </form>
              )}
            </details>
          ))}
        </div>
      )}

      {canChange && criteria.length < MAX_CRITERIA && (
        <details className="mt-6" open={criteria.length === 0}>
          <summary className="cursor-pointer font-semibold">{criteria.length === 0 ? "Start a rubric" : "Add a criterion"}</summary>
          <form action={saveCriterion} className="mt-3">
            <Ids {...ids} />
            <CriterionFields />
            <button className="ui-btn mt-3">Add criterion</button>
          </form>
        </details>
      )}
    </section>
  );
}
