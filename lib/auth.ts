import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { system } from "./db";
import { SESSION_COOKIE as COOKIE, fingerprint, forgetTenant } from "./request-tenant";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number
) => Promise<Buffer>;

export const MIN_PASSWORD = 8; // shortest password the site accepts
const THIRTY_DAYS = 60 * 60 * 24 * 30; // in seconds

// Stored as "salt:hash". The salt makes identical passwords hash differently.
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scryptAsync(password, salt, 64);
  return `${salt}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = await scryptAsync(password, salt, expected.length);
  return timingSafeEqual(actual, expected);
}

// The database keeps only a fingerprint of each session token. Sessions are read
// with `system`: who is signed in has to be known before anything can be
// narrowed to their organization.

// Whether the session cookie is marked Secure, which makes browsers send it
// over HTTPS only. A production build does so unless SESSION_COOKIE_SECURE=false
// is set, which is meant for a site reached over plain http:// on a home
// network. Remove that setting as soon as the site is served over HTTPS.
function cookieSecure() {
  return process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false";
}

export async function createSession(learnerId: number) {
  const token = randomBytes(32).toString("hex");
  await system.session.create({
    data: {
      id: fingerprint(token),
      learnerId,
      expiresAt: new Date(Date.now() + THIRTY_DAYS * 1000),
    },
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: THIRTY_DAYS,
    secure: cookieSecure(),
  });
}

// The stored id of the session this request is signed in with, if any.
export async function currentSessionId() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? fingerprint(token) : null;
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    await system.session.deleteMany({ where: { id: fingerprint(token) } });
    forgetTenant(fingerprint(token));
  }
  store.delete(COOKIE);
}

export async function getCurrentLearner() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const session = await system.session.findUnique({
    where: { id: fingerprint(token) },
    include: { learner: { include: { organization: { select: { id: true, name: true, isHome: true } } } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  return session.learner;
}

// For pages and actions that need an account: sends signed-out visitors to the
// sign-in page, and anyone still on a password someone else chose for them to
// the page where they set their own.
export async function requireLearner() {
  const learner = await getCurrentLearner();
  if (!learner) redirect("/login");
  if (learner.mustChangePassword) redirect("/account?must=1");
  return learner;
}
