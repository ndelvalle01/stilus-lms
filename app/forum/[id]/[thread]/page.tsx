import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { withId } from "@/lib/classroom-ids";
import { momentText } from "@/lib/assignments";
import { MAX_BODY, forumAccess, forumTabs } from "@/lib/forum";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { deletePost, deleteThread, editPost, moderateThread, reply } from "../../actions";

type Props = { params: Promise<{ id: string; thread: string }>; searchParams: Promise<{ ok?: string; error?: string; edit?: string }> };

// One thread of a classroom's forum: the opening post, the replies, and the reply box.
async function Thread({ params, searchParams }: Props) {
  const { id, thread: threadParam } = await params;
  const a = await forumAccess(id);
  const { classroom } = a;
  const thread = await prisma.forumThread.findFirst({
    where: { id: Number(threadParam) || 0, classroomId: classroom.id },
    select: {
      id: true,
      title: true,
      pinned: true,
      locked: true,
      authorId: true,
      module: { select: { position: true, title: true } },
      posts: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, body: true, createdAt: true, editedAt: true, authorId: true, author: { select: { name: true, role: true } } },
      },
    },
  });
  if (!thread) notFound();
  const { ok, error, edit } = await searchParams;
  const list = `/forum/${classroom.id}`;
  const here = `${list}/${thread.id}`;
  const mayReply = a.mayPost && (!thread.locked || a.moderator);
  const mayChange = a.mayPost && (!thread.locked || a.moderator);
  const editing = mayChange ? Number(edit) : NaN;
  const first = thread.posts[0]?.id;
  const ownEmpty = thread.authorId === a.me.id && thread.posts.length <= 1 && !thread.locked;
  const hidden = (
    <>
      <input type="hidden" name="classroomId" value={classroom.id} />
      <input type="hidden" name="threadId" value={thread.id} />
    </>
  );

  return (
    <>
      <Banner
        crumbs={[
          ...(a.role === "student" ? [{ label: classroom.course.title, href: `/courses/${classroom.course.slug}` }] : [{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]),
          { label: "Discussion", href: list },
        ]}
        title={thread.title}
        subtitle={`${withId(classroom)}${thread.module ? ` · Chapter ${thread.module.position}: ${thread.module.title}` : ""} · ${thread.posts.length - 1} ${thread.posts.length - 1 === 1 ? "reply" : "replies"}${thread.locked ? " · locked" : ""}`}
        tabs={forumTabs(a, true)}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-4 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {a.open && (a.moderator || ownEmpty) && (
          <div className="ui-card flex flex-wrap items-center gap-x-4 gap-y-2 p-4 text-sm">
            <span className="text-muted">{a.moderator ? "Moderate this thread:" : "Nobody has replied yet:"}</span>
            {a.moderator &&
              [thread.pinned ? "unpin" : "pin", thread.locked ? "unlock" : "lock"].map((what) => (
                <form key={what} action={moderateThread}>
                  {hidden}
                  <input type="hidden" name="what" value={what} />
                  <button className="ui-link capitalize">{what}</button>
                </form>
              ))}
            <form action={deleteThread}>
              {hidden}
              <button className="ui-link">Delete thread</button>
            </form>
          </div>
        )}

        <ol className="space-y-4">
          {thread.posts.map((p) => {
            const staff = p.authorId === classroom.teacherId || p.author?.role === "ADMIN";
            const mine = p.authorId === a.me.id;
            return (
              <li key={p.id} id={`post-${p.id}`} className={`ui-card scroll-mt-6 p-5 ${staff ? "forum-staff" : ""}`}>
                <p className="text-xs text-muted">
                  <span className="text-sm font-semibold text-[color:var(--ink)]">{p.author?.name ?? "A former member"}</span>
                  {staff && <span className="ui-chip ml-2 text-xs">{p.authorId === classroom.teacherId ? "Teacher" : "Admin"}</span>}
                  <span className="ml-2">{momentText(p.createdAt)}</span>
                  {p.editedAt && <span> · edited {momentText(p.editedAt)}</span>}
                </p>
                {p.id === editing && mine ? (
                  <form action={editPost} className="mt-3">
                    {hidden}
                    <input type="hidden" name="postId" value={p.id} />
                    <label className="block text-sm">
                      <span className="sr-only">Your post</span>
                      <textarea name="body" required rows={5} maxLength={MAX_BODY} defaultValue={p.body} className="ui-input" />
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className="ui-btn">Save post</button>
                      <a className="ui-btn-ghost" href={`${here}#post-${p.id}`}>Cancel</a>
                    </div>
                  </form>
                ) : (
                  <div className="mt-2 whitespace-pre-line break-words">{p.body}</div>
                )}
                {mayChange && p.id !== editing && (mine || a.moderator) && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 text-xs">
                    {mine && <a className="ui-link" href={`${here}?edit=${p.id}#post-${p.id}`}>Edit</a>}
                    {p.id !== first && (
                      <form action={deletePost}>
                        {hidden}
                        <input type="hidden" name="postId" value={p.id} />
                        <button className="ui-link">Delete</button>
                      </form>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {mayReply ? (
          <section id="reply" aria-labelledby="reply-heading" className="ui-card scroll-mt-6 p-6">
            <h2 id="reply-heading" className="text-lg font-bold">Reply</h2>
            <form action={reply} className="mt-3">
              {hidden}
              <label className="block text-sm">
                <span className="sr-only">Your reply</span>
                <textarea name="body" required rows={4} maxLength={MAX_BODY} className="ui-input" />
              </label>
              <button className="ui-btn mt-3">Post reply</button>
              {thread.locked && <span className="ml-3 text-xs text-muted">The thread is locked; only you can still reply.</span>}
            </form>
          </section>
        ) : (
          <p className="ui-card p-4 text-sm text-muted">
            {!a.open ? "This classroom is closed, so the forum can be read but takes no more posts." : thread.locked ? "The teacher has locked this thread, so it takes no more replies." : "You may read this forum but not post in it."}
          </p>
        )}
      </main>
    </>
  );
}

export default function ThreadPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Thread {...props} />
    </Suspense>
  );
}
