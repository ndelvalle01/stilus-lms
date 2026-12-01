import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { ADMINISTRATION, adminCounts, adminLinks } from "@/lib/menus";
import Banner from "@/app/Banner";
import ParentCards from "@/app/ParentCards";
import { PanelsSkeleton } from "@/app/Skeletons";

// The parent page of Accounts and Entitlements. It shows only the pages this person may open.
async function Administration() {
  const me = await requireLearner();
  const links = await adminLinks(me);
  if (links.length === 0) notFound();
  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title={ADMINISTRATION.label}
        subtitle="Who has an account, which courses they have, and what each role may do."
        tabs={[{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-6 px-6 py-8">
        <ParentCards links={links} counts={await adminCounts(me, links)} />
      </main>
    </>
  );
}

export default function AdministrationPage() {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Administration />
    </Suspense>
  );
}
