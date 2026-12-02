import { withId } from "@/lib/classroom-ids";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { dayText } from "@/lib/classrooms";
import { syllabusData, syllabusText } from "@/lib/syllabus";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import SyllabusDoc from "../SyllabusDoc";
import PrintButton from "../PrintButton";

type Props = { params: Promise<{ id: string }> };

// The syllabus of one of a student's own classrooms, once the teacher has published it.
async function MySyllabus({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const seat = await prisma.classroom.findFirst({ where: { id, students: { some: { learnerId: me.id } } }, select: { id: true } });
  if (!seat) notFound();
  const data = await syllabusData(seat.id);
  if (!data) notFound();
  const published = data.saved?.publishedAt ?? null;
  const course = `/courses/${data.course.slug}`;

  return (
    <>
      <Banner
        crumbs={[{ label: data.course.title, href: course }]}
        title="Syllabus"
        subtitle={`${withId(data.classroom)} · taught by ${data.teacher.name} · ${data.classroom.dates}${published ? ` · published ${dayText(published)}` : ""}`}
        tabs={[{ label: "⌂ Course home", href: course }, { label: "Announcements", href: `/announcements/${seat.id}` }, { label: "Discussion", href: `/forum/${seat.id}` }, { label: "My grades", href: `/grades/${seat.id}` }, { label: "My assignments", href: "/assignments" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-5xl space-y-6 px-6 py-8">
        {published ? (
          <>
            <div className="no-print flex justify-end"><PrintButton /></div>
            <SyllabusDoc data={data} text={await syllabusText(data)} />
          </>
        ) : (
          <p className="ui-card p-6 text-sm text-muted">Your teacher has not published the syllabus for this classroom yet.</p>
        )}
      </main>
    </>
  );
}

export default function MySyllabusPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <MySyllabus {...props} />
    </Suspense>
  );
}
