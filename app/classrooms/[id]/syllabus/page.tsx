import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { dayText } from "@/lib/classrooms";
import { MAX_LONG, MAX_SHORT, syllabusData, syllabusText } from "@/lib/syllabus";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import SyllabusDoc from "@/app/syllabus/SyllabusDoc";
import PrintButton from "@/app/syllabus/PrintButton";
import { saveSyllabus } from "./actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

// A classroom's syllabus for its teacher: the document as students will see it,
// and the form for the parts the teacher writes.
async function Syllabus({ params, searchParams }: Props) {
  const { classroom, tabs, mine } = await classroomView((await params).id);
  const data = await syllabusData(classroom.id);
  if (!data) notFound();
  const text = await syllabusText(data);
  const { ok, error } = await searchParams;
  const published = data.saved?.publishedAt ?? null;

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Syllabus"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${published ? `published ${dayText(published)}` : data.saved ? "saved, not published" : "not written yet"}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok no-print" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error no-print" role="alert">{error}</p>}

        <section aria-label="Status" className="ui-card no-print flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p>
            {published
              ? "Students in this classroom can read this syllabus."
              : data.saved
                ? "This syllabus is saved but not published, so students cannot see it yet."
                : "Nothing is saved yet. The text below is a starting point: edit it, then save or publish."}
            {!data.university && " This course is not placed in a university, so no university statements are added."}
          </p>
          <PrintButton />
        </section>

        <SyllabusDoc data={data} text={text} />

        {mine && (
          <section id="edit" aria-labelledby="edit-heading" className="ui-card no-print scroll-mt-6 p-6">
            <h2 id="edit-heading" className="text-xl font-bold">Write the syllabus</h2>
            <p className="mt-1 text-sm text-muted">
              You write the parts below. Dates, graded work, weights and the weekly schedule come from the classroom,
              its Assignments page and its Gradebook, and follow any change made there. Leave a blank line between
              paragraphs; a short line on its own becomes a heading.
            </p>
            <form action={saveSyllabus} className="mt-4 space-y-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <label className="block text-sm">
                <span className="ui-label">Course description</span>
                <textarea name="description" rows={4} maxLength={MAX_LONG} defaultValue={text.description} className="ui-input mt-1" />
              </label>
              <label className="block text-sm">
                <span className="ui-label">Learning outcomes, one per line</span>
                <textarea name="outcomes" rows={8} maxLength={MAX_LONG} defaultValue={text.outcomes} className="ui-input mt-1" />
                <span className="mt-1 block text-xs text-muted">
                  Each line completes &ldquo;By the end of this course, students will be able to&hellip;&rdquo;. The starting list is taken from the book&rsquo;s own learning objectives.
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="ui-label">How to contact you</span>
                  <textarea name="contact" rows={2} maxLength={MAX_SHORT} defaultValue={text.contact} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Office hours</span>
                  <textarea name="officeHours" rows={2} maxLength={MAX_SHORT} defaultValue={text.officeHours} className="ui-input mt-1" />
                </label>
              </div>
              <label className="block text-sm">
                <span className="ui-label">Other materials <span className="font-normal text-muted">(the book is listed for you)</span></span>
                <textarea name="materials" rows={2} maxLength={MAX_LONG} defaultValue={text.materials} className="ui-input mt-1" />
              </label>
              <label className="block text-sm">
                <span className="ui-label">Grading scale</span>
                <textarea name="gradingScale" rows={7} maxLength={MAX_LONG} defaultValue={text.gradingScale} className="ui-input mt-1" />
              </label>
              <label className="block text-sm">
                <span className="ui-label">Course policies <span className="font-normal text-muted">(late work, attendance, make-up exams)</span></span>
                <textarea name="policies" rows={6} maxLength={MAX_LONG} defaultValue={text.policies} className="ui-input mt-1" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button name="intent" value="save" className="ui-btn-ghost">{published ? "Save changes" : "Save without publishing"}</button>
                {published ? (
                  <button name="intent" value="withdraw" className="ui-btn-ghost">Save and withdraw from students</button>
                ) : (
                  <button name="intent" value="publish" className="ui-btn">Save and publish to students</button>
                )}
              </div>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function SyllabusPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Syllabus {...props} />
    </Suspense>
  );
}
