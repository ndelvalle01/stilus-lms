import { partWords } from "@/lib/parts";
import FormatBox from "@/app/FormatBox";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { withId } from "@/lib/classroom-ids";
import { momentText } from "@/lib/assignments";
import { MAX_BODY, MAX_TITLE, forumAccess, forumTabs } from "@/lib/forum";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { startThread } from "../actions";
import Seen from "../Seen";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string; chapter?: string }> };

// A classroom's discussion forum: its threads, and the form to start one.
async function Forum({ params, searchParams }: Props) {
  const a = await forumAccess((await params).id);
  const { classroom } = a;
  const { ok, error, chapter } = await searchParams;
  const w = partWords(classroom.course.slug);
  const [chapters, visit] = await Promise.all([
    prisma.module.findMany({ where: { courseId: classroom.course.id }, orderBy: { position: "asc" }, select: { id: true, position: true, title: true } }),
    prisma.forumVisit.findUnique({ where: { classroomId_learnerId: { classroomId: classroom.id, learnerId: a.me.id } }, select: { seenAt: true } }),
  ]);
  const only = chapters.find((c) => c.position === Number(chapter));
  const threads = await prisma.forumThread.findMany({
    where: { classroomId: classroom.id, ...(only ? { moduleId: only.id } : {}) },
    orderBy: [{ pinned: "desc" }, { lastPostAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      pinned: true,
      locked: true,
      createdAt: true,
      lastPostAt: true,
      authorId: true,
      author: { select: { name: true } },
      module: { select: { position: true } },
      posts: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { authorId: true } },
      _count: { select: { posts: true } },
    },
  });
  const tagged = new Set(
    (await prisma.forumThread.findMany({ where: { classroomId: classroom.id, moduleId: { not: null } }, distinct: ["moduleId"], select: { moduleId: true } })).map((t) => t.moduleId)
  );
  // New: a post since the person last opened the forum, unless that latest post is their own.
  const isNew = (t: { lastPostAt: Date; posts: { authorId: number | null }[] }) =>
    t.posts[0]?.authorId !== a.me.id && (!visit || t.lastPostAt > visit.seenAt);
  const fresh = threads.filter(isNew).length;
  const base = `/forum/${classroom.id}`;

  return (
    <>
      <Banner
        crumbs={a.role === "student" ? [{ label: classroom.course.title, href: `/courses/${classroom.course.slug}` }] : [{ label: "Classrooms", href: "/classrooms" }, { label: classroom.name, href: `/classrooms/${classroom.id}` }]}
        title="Forum"
        subtitle={`${withId(classroom)} · ${classroom.course.title} · ${threads.length} ${threads.length === 1 ? "thread" : "threads"}${only ? ` on ${w.one} ${only.position}` : ""}${a.open ? "" : " · closed, read only"}`}
        tabs={forumTabs(a)}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}
        {fresh > 0 && !only && <Seen classroomId={classroom.id} />}

        {tagged.size > 0 && (
          <nav aria-label={`Filter by ${w.one}`} className="flex flex-wrap items-center gap-2 text-sm">
            <a className={`ui-chip ${only ? "" : "font-bold"}`} href={base}>All threads</a>
            {chapters.filter((c) => tagged.has(c.id)).map((c) => (
              <a key={c.id} className={`ui-chip ${only?.id === c.id ? "font-bold" : ""}`} href={`${base}?chapter=${c.position}`} title={c.title}>
                {w.One} {c.position}
              </a>
            ))}
          </nav>
        )}

        <section aria-labelledby="threads-heading" className="ui-card p-6">
          <h2 id="threads-heading" className="text-xl font-bold">Threads</h2>
          {threads.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              {only ? `No thread is tagged with this ${w.one}.` : a.mayPost ? "Nobody has started a thread yet. Ask the first question below." : "Nobody has started a thread yet."}
            </p>
          ) : (
            <ul className="forum-list mt-3">
              {threads.map((t) => (
                <li key={t.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    {t.pinned && <span className="ui-chip text-xs">Pinned</span>}
                    {t.locked && <span className="ui-chip text-xs">Locked</span>}
                    {isNew(t) && <span className="ui-flag">New</span>}
                    <a className="ui-link text-base font-semibold" href={`${base}/${t.id}`}>{t.title}</a>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {t.module && <>{w.One} {t.module.position} · </>}
                    started by {t.author?.name ?? "a former member"}
                    {t.authorId === classroom.teacherId && " (teacher)"} · {t._count.posts - 1} {t._count.posts - 1 === 1 ? "reply" : "replies"} · last post {momentText(t.lastPostAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {a.mayPost && (
          <section id="start" aria-labelledby="start-heading" className="ui-card scroll-mt-6 p-6">
            <h2 id="start-heading" className="text-xl font-bold">Start a thread</h2>
            <form action={startThread} className="mt-4">
              <input type="hidden" name="classroomId" value={classroom.id} />
              <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
                <label className="block text-sm">
                  <span className="ui-label">Title</span>
                  <input name="title" required maxLength={MAX_TITLE} className="ui-input mt-1" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">{w.One}</span>
                  <select name="moduleId" required defaultValue={only?.id ?? ""} className="ui-input mt-1">
                    <option value="" disabled>Choose a {w.one}</option>
                    {chapters.map((c) => (
                      <option key={c.id} value={c.id}>{c.position}. {c.title}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mt-3 text-sm">
                <FormatBox name="body" label="Message" required rows={5} maxLength={MAX_BODY} />
              </div>
              <button className="ui-btn mt-4">Start thread</button>
              <p className="mt-2 text-xs text-muted">
                Everyone in this classroom can read and reply. {classroom.teacher.name} moderates this forum.
              </p>
            </form>
          </section>
        )}
      </main>
    </>
  );
}

export default function ForumPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Forum {...props} />
    </Suspense>
  );
}
