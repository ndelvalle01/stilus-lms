import { headers } from "next/headers";
import { prisma } from "./db";

// Slows down password guessing. Every failed sign-in is recorded against the
// email tried and, when the request names one, the address it came from.
// Too many failures inside the window and further tries are refused until
// the oldest ones age out. A correct sign-in clears the email's count.

const WINDOW_MINUTES = 15;
const LIMITS = { email: 5, ip: 30, account: 5 } as const; // failures allowed per window
export const LOCK_MINUTES = WINDOW_MINUTES;

type Kind = keyof typeof LIMITS;
const key = (kind: Kind, value: string) => `${kind}:${value.toLowerCase().slice(0, 200)}`;
const since = () => new Date(Date.now() - WINDOW_MINUTES * 60_000);

// The caller's address as reported by a reverse proxy. Without a proxy there is
// no trustworthy address, so only the per-email limit applies.
async function callerAddress() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || null;
}

async function keysFor(kind: Kind, value: string) {
  const keys = [key(kind, value)];
  const address = await callerAddress();
  if (address) keys.push(key("ip", address));
  return keys;
}

async function overLimit(k: string) {
  const kind = k.split(":")[0] as Kind;
  const failures = await prisma.signInAttempt.count({ where: { key: k, at: { gte: since() } } });
  return failures >= LIMITS[kind];
}

// True when this email (or this caller) has used up its tries for now.
export async function tooManyTries(kind: Kind, value: string) {
  for (const k of await keysFor(kind, value)) if (await overLimit(k)) return true;
  return false;
}

export async function recordFailure(kind: Kind, value: string) {
  const keys = await keysFor(kind, value);
  await prisma.signInAttempt.createMany({ data: keys.map((k) => ({ key: k })) });
  // Old rows are of no further use; clear them as we go so the table stays small.
  await prisma.signInAttempt.deleteMany({ where: { at: { lt: since() } } });
}

export async function clearFailures(kind: Kind, value: string) {
  await prisma.signInAttempt.deleteMany({ where: { key: key(kind, value) } });
}
