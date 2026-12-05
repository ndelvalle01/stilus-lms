import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { system } from "./db";
import type { Tenant } from "./tenant";

// The tenant of the current web request, from its session cookie. Loaded only
// inside the web server (see lib/db.ts).

export const SESSION_COOKIE = "lms_session";
export const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");

// A page runs many queries, each of which asks who it is for. The answer is
// kept for a few seconds per session so that only the first one looks it up.
// The age is measured with the timing clock, not the wall clock: the framework
// refuses the wall clock while it prepares a page ahead of the request.
const KEEP_MS = 3000;
const recent = new Map<string, { at: number; tenant: Tenant }>();

export function forgetTenant(sessionId: string) {
  recent.delete(sessionId);
}

export async function findTenant(): Promise<Tenant> {
  let token: string | undefined;
  try {
    token = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch (error) {
    // Outside a request (a cached function, or work at build time) there is no
    // one to show an organization's rows to. Anything else is the framework's
    // own signal and is passed on.
    if (error instanceof Error && /outside a request scope|"use cache"|use cache/i.test(error.message)) return { kind: "none" };
    throw error;
  }
  if (!token) return { kind: "none" };
  const id = fingerprint(token);
  const now = performance.now();
  const kept = recent.get(id);
  if (kept && now - kept.at < KEEP_MS) return kept.tenant;
  const session = await system.session.findUnique({
    where: { id },
    select: { expiresAt: true, learner: { select: { organizationId: true, organization: { select: { isHome: true, nonCommercialUse: true } } } } },
  });
  const tenant: Tenant =
    session && session.expiresAt > new Date()
      ? {
          kind: "org",
          id: session.learner.organizationId,
          home: session.learner.organization.isHome,
          nonCommercial: session.learner.organization.nonCommercialUse,
        }
      : { kind: "none" };
  if (recent.size > 5000) recent.clear();
  recent.set(id, { at: now, tenant });
  return tenant;
}
