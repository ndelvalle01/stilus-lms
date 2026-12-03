import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { chaptersLabel, planCourse, plansHref, type PlanDoc } from "@/lib/plans";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";

type Props = { params: Promise<{ slug: string }> };

// The session plans of a course, for whoever leads it.
async function Plans({ params }: Props) {
  const { course } = await planCourse((await params).slug);
  const plans = await prisma.lessonPlan.findMany({ where: { courseId: course.id }, orderBy: { position: "asc" } });
  const home = `/courses/${course.slug}`;

  return (
    <>
      <Banner
        crumbs={[{ label: course.title, href: home }]}
        title="Lesson plans"
        subtitle={`${course.title} · ${plans.length} ${plans.length === 1 ? "session" : "sessions"} · for leaders and teachers; students do not see these`}
        tabs={[{ label: "⌂ Course home", href: home }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-4 px-6 py-8">
        {plans.length === 0 ? (
          <p className="ui-card p-6 text-sm text-muted">No lesson plans have been written for this course yet.</p>
        ) : (
          <ol className="space-y-4">
            {plans.map((p) => {
              const doc = p.plan as PlanDoc;
              return (
                <li key={p.id} className="ui-card p-6">
                  <p className="ui-label">
                    Session {p.position} · {chaptersLabel(p.fromChapter, p.toChapter, course.slug)} · {doc.minutes} minutes
                  </p>
                  <h2 className="mt-1 text-xl font-bold">
                    <a className="ui-link" href={plansHref(course.slug, p.position)}>{p.title}</a>
                  </h2>
                  <p className="mt-2">{doc.bigIdea}</p>
                  <a className="ui-link mt-3 inline-block text-sm font-semibold" href={plansHref(course.slug, p.position)}>Open the plan →</a>
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </>
  );
}

export default function PlansPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Plans {...props} />
    </Suspense>
  );
}
