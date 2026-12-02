import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { dayText } from "@/lib/classrooms";
import { withId } from "@/lib/classroom-ids";
import { ORDER } from "@/lib/announcements";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import AnnouncementList from "../AnnouncementList";
import Seen from "./Seen";

type Props = { params: Promise<{ id: string }> };

// The announcements of one of a student's own classrooms. Opening the page is
// what marks them as seen.
async function MyAnnouncements({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const me = await requireLearner();
  const seat = await prisma.classroomStudent.findUnique({
    where: { classroomId_learnerId: { classroomId: id, learnerId: me.id } },
    select: {
      announcementsSeenAt: true,
      classroom: {
        select: {
          id: true,
          code: true,
          name: true,
          startDate: true,
          endDate: true,
          teacher: { select: { name: true } },
          course: { select: { slug: true, title: true } },
          announcements: {
            orderBy: ORDER,
            select: { id: true, title: true, body: true, pinned: true, createdAt: true, updatedAt: true, author: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!seat) notFound();
  const { classroom } = seat;
  const items = classroom.announcements;
  const seenAt = seat.announcementsSeenAt;
  const fresh = items.filter((a) => !seenAt || a.createdAt > seenAt).length;
  const course = `/courses/${classroom.course.slug}`;

  return (
    <>
      <Banner
        crumbs={[{ label: classroom.course.title, href: course }]}
        title="Announcements"
        subtitle={`${withId(classroom)} · taught by ${classroom.teacher.name} · ${dayText(classroom.startDate)} to ${dayText(classroom.endDate)}${fresh > 0 ? ` · ${fresh} new` : ""}`}
        tabs={[
          { label: "⌂ Course home", href: course },
          { label: "Discussion", href: `/forum/${classroom.id}` },
          { label: "Syllabus", href: `/syllabus/${classroom.id}` },
          { label: "My grades", href: `/grades/${classroom.id}` },
          { label: "My assignments", href: "/assignments" },
        ]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        {fresh > 0 && <Seen classroomId={classroom.id} />}
        {items.length === 0 ? (
          <p className="ui-card p-6 text-sm text-muted">Your teacher has not announced anything in this classroom yet.</p>
        ) : (
          <AnnouncementList items={items} isNew={(a) => !seenAt || a.createdAt > seenAt} />
        )}
      </main>
    </>
  );
}

export default function MyAnnouncementsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <MyAnnouncements {...props} />
    </Suspense>
  );
}
