import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { TEACHING, teachingCounts, teachingLinks } from "@/lib/menus";
import Banner from "@/app/Banner";
import ParentCards from "@/app/ParentCards";
import { PanelsSkeleton } from "@/app/Skeletons";

// The parent page of the Exam Builder and Reports. It shows only the pages this person may open.
async function Teaching() {
  const me = await requireLearner();
  const links = await teachingLinks(me);
  if (links.length === 0) notFound();
  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title={TEACHING.label}
        subtitle="Build exams for your courses and see how your students are doing."
        tabs={[{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        <ParentCards links={links} counts={await teachingCounts(me, links)} />
      </main>
    </>
  );
}

export default function TeachingPage() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Teaching />
    </Suspense>
  );
}
