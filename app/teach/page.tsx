import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireLearner } from "@/lib/auth";
import { can } from "@/lib/entitlements";
import { courseIdsFor, onlyCourses } from "@/lib/access";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { createExam } from "./actions";
import { STATUS_LABEL } from "./rules";

type Props = { searchParams: Promise<{ course?: string; ok?: string; error?: string }> };
const HOME = [{ label: "⌂ Course Library", href: "/" }];
const CRUMBS = [{ label: "Teaching", href: "/teaching" }];

type Row = {
  id: number;
  title: string;
  status: string;
  authorId: number | null;
  updatedAt: Date;
  author: { name: string } | null;
  module: { position: number; course: { title: string } };
  _count: { questions: number };
};

function ExamTable({ rows, empty }: { rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="mt-3 text-sm text-muted">{empty}</p>;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="ui-table ui-matrix w-full text-sm">
        <thead>
          <tr>
            <th scope="col">Exam</th>
            <th scope="col">Course</th>
            <th scope="col">Author</th>
            <th scope="col" className="text-right">Questions</th>
            <th scope="col">Status</th>
            <th scope="col">Updated</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <th scope="row">
                <a className="ui-link" href={`/teach/exams/${e.id}`}>{e.title}</a>
              </th>
              <td>
                {e.module.course.title} · Ch. {e.module.position}
              </td>
              <td>{e.author?.name ?? "—"}</td>
              <td className="text-right tabular-nums">{e._count.questions}</td>
              <td>
                <span className={`ui-status ui-status-${e.status.toLowerCase()}`}>{STATUS_LABEL[e.status]}</span>
              </td>
              <td>{e.updatedAt.toISOString().slice(0, 10)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Teach({ searchParams }: Props) {
  const me = await requireLearner();
  if (!me || !(await can(me, "exam", "read"))) {
    return (
      <>
        <Banner crumbs={CRUMBS} title="Exam Builder" tabs={HOME} bar="ui-accent-bar" />
        <div className="mx-auto w-full max-w-6xl px-6 py-8">
          <p className="ui-card max-w-md p-6">
            The Exam Builder is for teachers. Ask the Admin to give your account the Teacher role.
          </p>
        </div>
      </>
    );
  }
  const { course: slug, ok, error } = await searchParams;
  const mayCreate = await can(me, "exam", "create");
  const mayReview = await can(me, "exam", "update");

  // Teachers see and build exams only for courses assigned to them.
  const ids = await courseIdsFor(me);
  const exams: Row[] = await prisma.assessment.findMany({
    where: { kind: "EXAM", authorId: { not: null }, ...(ids === null ? {} : { module: { courseId: { in: ids } } }) },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      authorId: true,
      updatedAt: true,
      author: { select: { name: true } },
      module: { select: { position: true, course: { select: { title: true } } } },
      _count: { select: { questions: true } },
    },
  });
  const isAdmin = me.role === "ADMIN";
  const toReview = mayReview
    ? exams.filter((e) => e.status === "IN_REVIEW" && (e.authorId !== me.id || isAdmin))
    : [];
  const mine = exams.filter((e) => e.authorId === me.id);
  const others = exams.filter((e) => e.authorId !== me.id && !toReview.includes(e));

  const courses = mayCreate
    ? await prisma.course.findMany({
        where: onlyCourses(ids),
        orderBy: { title: "asc" },
        select: { slug: true, title: true },
      })
    : [];
  const chapters =
    mayCreate && slug
      ? await prisma.module.findMany({
          where: { course: { slug, ...onlyCourses(ids) } },
          orderBy: { position: "asc" },
          select: { id: true, position: true, title: true },
        })
      : [];

  return (
    <>
      <Banner
        crumbs={CRUMBS}
        title="Exam Builder"
        subtitle="Write an exam from a chapter's lessons, have another teacher verify it, then publish it to the course."
        tabs={HOME}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-8 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        {mayCreate && (
          <section aria-labelledby="new-heading" className="ui-card p-6">
            <h2 id="new-heading" className="text-xl font-bold">New exam</h2>
            <form method="get" action="/teach" className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block min-w-64 flex-1 text-sm">
                <span className="ui-label">1. Course</span>
                <select name="course" defaultValue={slug ?? ""} className="ui-input mt-1" required>
                  <option value="" disabled>
                    {courses.length === 0 ? "No courses are assigned to you" : "Choose a course…"}
                  </option>
                  {courses.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.title}</option>
                  ))}
                </select>
              </label>
              <button className="ui-btn-ghost">Show chapters</button>
            </form>
            {slug && chapters.length > 0 && (
              <form action={createExam} className="mt-4 grid gap-3 sm:grid-cols-[2fr_2fr_1fr_auto] sm:items-end">
                <label className="block text-sm">
                  <span className="ui-label">2. Chapter</span>
                  <select name="moduleId" className="ui-input mt-1" required>
                    {chapters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.position}. {m.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Title (optional)</span>
                  <input name="title" className="ui-input mt-1" maxLength={200} placeholder="Chapter exam" />
                </label>
                <label className="block text-sm">
                  <span className="ui-label">Minutes (optional)</span>
                  <input name="timeLimit" type="number" min={1} max={600} className="ui-input mt-1" placeholder="No limit" />
                </label>
                <button className="ui-btn">Create draft</button>
              </form>
            )}
            {slug && chapters.length === 0 && <p className="mt-3 text-sm text-muted">That course has no chapters.</p>}
          </section>
        )}

        {mayReview && (
          <section aria-labelledby="review-heading" className="ui-card p-6">
            <h2 id="review-heading" className="text-xl font-bold">Waiting for your review</h2>
            <ExamTable rows={toReview} empty="No exams are waiting for you to verify." />
          </section>
        )}
        <section aria-labelledby="mine-heading" className="ui-card p-6">
          <h2 id="mine-heading" className="text-xl font-bold">Your exams</h2>
          <ExamTable rows={mine} empty="You have not started an exam yet." />
        </section>
        {others.length > 0 && (
          <section aria-labelledby="others-heading" className="ui-card p-6">
            <h2 id="others-heading" className="text-xl font-bold">Other teachers&rsquo; exams</h2>
            <ExamTable rows={others} empty="" />
          </section>
        )}
      </main>
    </>
  );
}

export default function TeachPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Teach {...props} />
    </Suspense>
  );
}
