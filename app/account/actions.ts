"use server";

import { redirect } from "next/navigation";
import { prisma, system } from "@/lib/db";
import {
  MIN_PASSWORD,
  createSession,
  currentSessionId,
  destroySession,
  getCurrentLearner,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { clearFailures, recordFailure, tooManyTries } from "@/lib/ratelimit";

// A real "salt:hash" for a password nobody has, so a sign-in for an unknown
// email takes as long as one for a real account and timing reveals nothing.
const DECOY =
  "00000000000000000000000000000000:" +
  "0000000000000000000000000000000000000000000000000000000000000000".repeat(2);

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 1000);

  if (await tooManyTries("email", email)) redirect("/login?error=locked");

  // Nobody is signed in yet, so the account is looked up across every organization.
  const learner = await system.learner.findUnique({ where: { email } });
  const ok = await verifyPassword(password, learner?.passwordHash ?? DECOY);
  // One message for both failures, so the form never reveals which emails have accounts.
  if (!learner || !learner.passwordHash || !ok) {
    await recordFailure("email", email);
    redirect("/login?error=invalid");
  }

  await clearFailures("email", email);
  await system.session.deleteMany({ where: { learnerId: learner.id, expiresAt: { lt: new Date() } } });
  await createSession(learner.id);
  redirect(learner.mustChangePassword ? "/account?must=1" : "/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

function back(kind: "ok" | "error", message: string, must: boolean): never {
  redirect(`/account?${must ? "must=1&" : ""}${kind}=${encodeURIComponent(message)}`);
}

// Lets a signed-in person replace their own password. Every other device is signed out.
export async function changePassword(formData: FormData) {
  const me = await getCurrentLearner();
  if (!me) redirect("/login");
  const must = me.mustChangePassword;
  const who = String(me.id);

  const current = String(formData.get("current") ?? "").slice(0, 1000);
  const next = String(formData.get("next") ?? "");
  const again = String(formData.get("again") ?? "");

  if (await tooManyTries("account", who))
    back("error", "Too many wrong tries. Wait a few minutes, then try again.", must);
  if (!me.passwordHash || !(await verifyPassword(current, me.passwordHash))) {
    await recordFailure("account", who);
    back("error", "The current password is not right.", must);
  }
  if (next.length < MIN_PASSWORD) back("error", `The new password needs at least ${MIN_PASSWORD} characters.`, must);
  if (next.length > 200) back("error", "The new password is too long.", must);
  if (next !== again) back("error", "The two new passwords do not match.", must);
  if (next === current) back("error", "The new password must differ from the current one.", must);
  if (next.toLowerCase() === me.email.toLowerCase()) back("error", "Do not use your email address as the password.", must);

  const here = await currentSessionId();
  await clearFailures("account", who);
  await prisma.$transaction([
    prisma.learner.update({
      where: { id: me.id },
      data: { passwordHash: await hashPassword(next), mustChangePassword: false },
    }),
    prisma.session.deleteMany({ where: { learnerId: me.id, ...(here ? { id: { not: here } } : {}) } }),
  ]);
  if (must) redirect("/?welcome=1");
  back("ok", "Password changed. Other devices have been signed out.", false);
}
