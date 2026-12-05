import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireLearner } from "@/lib/auth";
import { ACTIONS, ACTION_LABEL, RESOURCES, ROLE_LABEL, can, entitlementsFor, type Role } from "@/lib/entitlements";
import { ADMINISTRATION } from "@/lib/menus";
import Banner from "@/app/Banner";
import { PanelsSkeleton } from "@/app/Skeletons";
import { saveEntitlement } from "@/app/admin/actions";

type Props = { searchParams: Promise<{ ok?: string; error?: string }> };
const TABLE_ROLES: Role[] = ["ADMIN", "PRESIDENT", "DEAN", "CHAIR", "TEACHER", "LEARNER"];

// The entitlements table: what each role may do with each resource.
async function Entitlements({ searchParams }: Props) {
  const me = await requireLearner();
  const [seeTable, mayEdit] = await Promise.all([can(me, "entitlement", "read"), can(me, "entitlement", "update")]);
  // One table serves every organization, so only the organization that runs the site changes it.
  const editTable = mayEdit && me.organization.isHome;
  if (!seeTable) notFound();
  const { ok, error } = await searchParams;
  const table = await Promise.all(TABLE_ROLES.map(async (role) => ({ role, rows: await entitlementsFor(role) })));

  return (
    <>
      <Banner
        crumbs={[{ label: ADMINISTRATION.label, href: ADMINISTRATION.href }]}
        title="Entitlements"
        subtitle="Set what each role may create, read, update, delete and assign."
        tabs={[{ label: "← Administration", href: ADMINISTRATION.href }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-6xl space-y-8 px-6 py-8">
        {ok && <p className="ui-flash ui-flash-ok" role="status">{ok}</p>}
        {error && <p className="ui-flash ui-flash-error" role="alert">{error}</p>}

        <section aria-labelledby="ent-heading" className="ui-card p-6">
          <h2 id="ent-heading" className="text-xl font-bold">Roles and resources</h2>
          <p className="mt-1 text-sm text-muted">
            One row per role and resource. The Admin row is fixed at full control.
            {!me.organization.isHome && " This table is shared by every organization on the site and is set by the platform's Admin."}
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="ui-table ui-matrix w-full text-sm">
              <thead>
                <tr>
                  <th scope="col">Role</th>
                  <th scope="col">Resource</th>
                  {ACTIONS.map((a) => (
                    <th key={a} scope="col" className="text-center">{ACTION_LABEL[a]}</th>
                  ))}
                  <th scope="col"><span className="sr-only">Save</span></th>
                </tr>
              </thead>
              <tbody>
                {table.flatMap(({ role, rows }) =>
                  RESOURCES.map((r) => {
                    const locked = role === "ADMIN" || !editTable;
                    const formId = `ent-${role}-${r.id}`;
                    return (
                      <tr key={formId}>
                        <th scope="row">{ROLE_LABEL[role]}</th>
                        <td>
                          <span className="font-semibold">{r.label}</span>
                          <span className="block text-xs text-muted">{r.note}</span>
                        </td>
                        {ACTIONS.map((a) => (
                          <td key={a} className="text-center">
                            <input
                              form={formId}
                              type="checkbox"
                              name={a}
                              defaultChecked={rows[r.id][a]}
                              disabled={locked}
                              aria-label={`${ROLE_LABEL[role]} may ${ACTION_LABEL[a].toLowerCase()} ${r.label.toLowerCase()}`}
                            />
                          </td>
                        ))}
                        <td className="text-right">
                          {locked ? (
                            <span className="whitespace-nowrap text-xs text-muted">{role === "ADMIN" ? "Full control" : "Read only"}</span>
                          ) : (
                            <form id={formId} action={saveEntitlement}>
                              <input type="hidden" name="role" value={role} />
                              <input type="hidden" name="resource" value={r.id} />
                              <button className="ui-tool">Save</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}

export default function EntitlementsPage(props: Props) {
  return (
    <Suspense fallback={<PanelsSkeleton />}>
      <Entitlements {...props} />
    </Suspense>
  );
}
