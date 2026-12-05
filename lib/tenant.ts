import { AsyncLocalStorage } from "node:async_hooks";

// Who a database query is being run for.
//
// - "org": a signed-in person. Queries see only their organization's rows.
// - "none": a web request from someone who is not signed in. Queries see no
//   organization's rows at all.
// - "system": no organization applies: a command-line script, or code that
//   deliberately works across organizations (signing in, running the platform).
//
// `nonCommercial` says whether the organization may use courses whose licence
// forbids commercial use. Left out, it may not.
export type Tenant = { kind: "org"; id: number; home: boolean; nonCommercial?: boolean } | { kind: "none" } | { kind: "system" };

const store = new AsyncLocalStorage<Tenant>();

// Runs a piece of work as a given tenant, whatever the request says. Used by
// tests and by scripts that act for one organization.
export function runAs<T>(tenant: Tenant, work: () => Promise<T>): Promise<T> {
  return store.run(tenant, work);
}

export const pinnedTenant = () => store.getStore();
