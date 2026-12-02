import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { withId } from "@/lib/classroom-ids";
import { MAX_BODY, MAX_TITLE, ORDER } from "@/lib/announcements";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { classroomView } from "@/app/classrooms/view";
import AnnouncementList, { type Shown } from "@/app/announcements/AnnouncementList";
import { deleteAnnouncement, editAnnouncement, pinAnnouncement, postAnnouncement } from "./actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string; edit?: string }> };

function Fields({ a }: { a?: Shown }) {
  return (
    <>
      <label className="block text-sm">
        <span className="ui-label">Title</span>
        <input name="title" required maxLength={MAX_TITLE} defaultValue={a?.title} className="ui-input mt-1" />
      </label>
      <label className="mt-3 block text-sm">
        <span className="ui-label">Announcement</span>
        <textarea name="body" required rows={5} maxLength={MAX_BODY} defaultValue={a?.body} className="ui-input mt-1" />
      </label>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" name="pinned" defaultChecked={a?.pinned} /> Pin to the top
      </label>
    </>
  );
}

// A classroom's announcements for its teacher: post, edit, pin and delete.
async function Announcements({ params, searchParams }: Props) {
  const { classroom, tabs, mine, isOpen } = await classroomView((await params).id);
  const { ok, error, edit } = await searchParams;
  const [items, readers] = await Promise.all([
    prisma.announcement.findMany({
      where: { classroomId: classroom.id },
      orderBy: ORDER,
      select: { id: true, title: true, body: true, pinned: true, createdAt: true, updatedAt: true, author: { select: { name: true } } },
    }),
    prisma.classroomStudent.findMany({ where: { classroomId: classroom.id }, select: { announcementsSeenAt: true } }),
  ]);
  const mayWrite = mine && isOpen;
  const editing = mayWrite ? items.find((a) => a.id === Number(edit)) : undefined;
  const base = `/classrooms/${classroom.id}/announcements`;
  const seenBy = (a: Shown) => readers.filter((r) => r.announcementsSeenAt && r.announcementsSeenAt >= a.createdAt).length;

  return (
    <>
      <Banner
        crumbs={[{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Announcements"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${items.length} ${items.length === 1 ? "announcement" : "announcements"}`}
        tabs={tabs}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {mayWrite && (
          <section id="write" aria-labelledby="write-heading" className={`ui-card scroll-mt-6 p-6 ${editing ? "ui-editing" : ""}`}>
            <h2 id="write-heading" className="text-xl font-bold">{editing ? "Edit announcement" : "Post an announcement"}</h2>
            <form action={editing ? editAnnouncement : postAnnouncement} className="mt-4" key={editing?.id ?? "new"}>
              <input type="hidden" name="classroomId" value={classroom.id} />
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <Fields a={editing} />
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className="ui-btn">{editing ? "Save announcement" : "Post to the classroom"}</button>
                {editing && <a className="ui-btn-ghost" href={base}>Cancel</a>}
              </div>
              {!editing && (
                <p className="mt-2 text-xs text-muted">
                  Students see it on their Announcements page, and a count of new announcements on their course page. No email is sent.
                </p>
              )}
            </form>
          </section>
        )}

        {items.length === 0 ? (
          <p className="ui-card p-6 text-sm text-muted">Nothing has been announced in this classroom yet.</p>
        ) : (
          <AnnouncementList
            items={items}
            tools={(a) => (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span>Seen by {seenBy(a)} of {readers.length} {readers.length === 1 ? "student" : "students"}</span>
                {mayWrite && (
                  <>
                    <a className="ui-link" href={`${base}?edit=${a.id}#write`}>Edit</a>
                    <form action={pinAnnouncement}>
                      <input type="hidden" name="classroomId" value={classroom.id} />
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="pin" value={a.pinned ? "no" : "yes"} />
                      <button className="ui-link">{a.pinned ? "Unpin" : "Pin"}</button>
                    </form>
                    <form action={deleteAnnouncement}>
                      <input type="hidden" name="classroomId" value={classroom.id} />
                      <input type="hidden" name="id" value={a.id} />
                      <button className="ui-link">Delete</button>
                    </form>
                  </>
                )}
              </div>
            )}
          />
        )}
      </main>
    </>
  );
}

export default function AnnouncementsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Announcements {...props} />
    </Suspense>
  );
}
