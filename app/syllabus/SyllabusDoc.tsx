import { partWords } from "@/lib/parts";
import { materialsLine } from "@/lib/source";
import { withId } from "@/lib/classroom-ids";
import { dayText } from "@/lib/classrooms";
import { momentText } from "@/lib/assignments";
import { CHANGE_NOTICE, blocks, lines, type SyllabusData, type SyllabusText } from "@/lib/syllabus";

const percent = (share: number) => `${(share * 100).toFixed(share * 100 >= 10 || share === 0 ? 0 : 1)}%`;

function Prose({ text }: { text: string }) {
  return (
    <>
      {blocks(text).map((b, i) =>
        b.heading ? <h3 key={i}>{b.text}</h3> : <p key={i} className="whitespace-pre-line">{b.text}</p>
      )}
    </>
  );
}

// The syllabus as a document, the same for the teacher, the student and the printer.
export default function SyllabusDoc({ data, text }: { data: SyllabusData; text: SyllabusText }) {
  const { classroom, course, teacher, graded, weeks } = data;
  const outcomes = lines(text.outcomes);
  const materials = materialsLine(course);
  const part = partWords(course.slug);
  const counted = graded.filter((g) => g.weight > 0);
  const share = (kind: string) => counted.filter((g) => g.kind === kind).reduce((n, g) => n + g.share, 0);
  return (
    <article className="syllabus ui-card p-6 sm:p-10">
      <header>
        {data.home && <p className="syllabus-home">{data.home}</p>}
        <h2 className="syllabus-title">{course.title}</h2>
        <p className="syllabus-sub">Course syllabus · {withId(classroom)}</p>
      </header>

      <section aria-labelledby="sy-info">
        <h3 id="sy-info" className="syllabus-h">Course information</h3>
        <dl className="syllabus-facts">
          <div><dt>Classroom</dt><dd>{classroom.name}</dd></div>
          {classroom.code && <div><dt>Classroom ID</dt><dd>{classroom.code}</dd></div>}
          <div><dt>Dates</dt><dd>{classroom.dates} ({classroom.length})</dd></div>
          <div><dt>Format</dt><dd>Online, on this site</dd></div>
          <div><dt>Estimated study time</dt><dd>{data.hours.toFixed(0)} hours of reading and exams</dd></div>
        </dl>
      </section>

      <section aria-labelledby="sy-teacher">
        <h3 id="sy-teacher" className="syllabus-h">Instructor</h3>
        <dl className="syllabus-facts">
          <div><dt>Name</dt><dd>{teacher.name}</dd></div>
          {text.contact && <div><dt>Contact</dt><dd className="whitespace-pre-line">{text.contact}</dd></div>}
          {text.officeHours && <div><dt>Office hours</dt><dd className="whitespace-pre-line">{text.officeHours}</dd></div>}
        </dl>
      </section>

      {text.description && (
        <section aria-labelledby="sy-about">
          <h3 id="sy-about" className="syllabus-h">Course description</h3>
          <Prose text={text.description} />
        </section>
      )}

      {outcomes.length > 0 && (
        <section aria-labelledby="sy-outcomes">
          <h3 id="sy-outcomes" className="syllabus-h">Learning outcomes</h3>
          <p>By the end of this course, students will be able to:</p>
          <ul>
            {outcomes.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="sy-materials">
        <h3 id="sy-materials" className="syllabus-h">Required materials</h3>
        <p>
          <em>{materials.work}</em>{materials.rest}
          {course.attributionUrl && <> and at <a href={course.attributionUrl}>{course.attributionUrl}</a></>}. There is nothing to buy.
        </p>
        {text.materials && <Prose text={text.materials} />}
      </section>

      <section aria-labelledby="sy-graded">
        <h3 id="sy-graded" className="syllabus-h">Graded work</h3>
        {counted.length === 0 ? (
          <p>No graded work has been set for this classroom yet.</p>
        ) : (
          <>
            <p>
              The final grade is the weighted average of {counted.filter((g) => g.kind === "Exam").length} chapter{" "}
              {counted.filter((g) => g.kind === "Exam").length === 1 ? "exam" : "exams"} ({percent(share("Exam"))} of the grade)
              {share("Assignment") > 0 && <> and {counted.filter((g) => g.kind === "Assignment").length} written {counted.filter((g) => g.kind === "Assignment").length === 1 ? "assignment" : "assignments"} ({percent(share("Assignment"))})</>}.
              An exam may be retaken; later attempts count for more than earlier ones.
            </p>
            <div className="overflow-x-auto">
              <table className="syllabus-table">
                <thead>
                  <tr><th scope="col">Work</th><th scope="col">{part.One}</th><th scope="col">Due</th><th scope="col" className="text-right">Share of grade</th></tr>
                </thead>
                <tbody>
                  {counted.map((g, i) => (
                    <tr key={i}>
                      <td>{g.kind === "Assignment" ? `Assignment: ${g.title}` : g.title}</td>
                      <td className="tabular-nums">{g.chapter}</td>
                      <td className="tabular-nums">{g.due ? (g.kind === "Assignment" ? momentText(g.due) : `by ${dayText(g.due)}`) : "—"}</td>
                      <td className="text-right tabular-nums">{percent(g.share)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {text.gradingScale && (
        <section aria-labelledby="sy-scale">
          <h3 id="sy-scale" className="syllabus-h">Grading scale</h3>
          <Prose text={text.gradingScale} />
        </section>
      )}

      <section aria-labelledby="sy-schedule">
        <h3 id="sy-schedule" className="syllabus-h">Schedule</h3>
        <p>Each {part.one} is listed in the week it should be finished, with its exam. Reading may begin earlier.</p>
        <div className="overflow-x-auto">
          <table className="syllabus-table">
            <thead>
              <tr><th scope="col">Week</th><th scope="col">Dates</th><th scope="col">Finish reading</th><th scope="col">Exams and assignments due</th></tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.number}>
                  <td className="tabular-nums">{w.number}</td>
                  <td className="whitespace-nowrap tabular-nums">{dayText(w.from)} to {dayText(w.to)}</td>
                  <td>
                    {w.chapters.length === 0 ? <span className="text-muted">Continue reading</span> : w.chapters.map((c) => <div key={c.position}>{part.One} {c.position}: {c.title}</div>)}
                  </td>
                  <td>
                    {w.exams.map((e, i) => <div key={`e${i}`}>{e}</div>)}
                    {w.assignments.map((a, i) => <div key={`a${i}`}>Assignment: {a.title} ({momentText(a.due)})</div>)}
                    {w.exams.length + w.assignments.length === 0 && <span className="text-muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {text.policies && (
        <section aria-labelledby="sy-policies">
          <h3 id="sy-policies" className="syllabus-h">Course policies</h3>
          <Prose text={text.policies} />
        </section>
      )}

      {data.statements && (
        <section aria-labelledby="sy-statements">
          <h3 id="sy-statements" className="syllabus-h">{data.university} statements</h3>
          <Prose text={data.statements} />
        </section>
      )}

      <section aria-labelledby="sy-change">
        <h3 id="sy-change" className="syllabus-h">Changes to this syllabus</h3>
        <p>{CHANGE_NOTICE}</p>
      </section>
    </article>
  );
}
