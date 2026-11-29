"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createSession, destroySession, verifyPassword } from "@/lib/auth";

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const learner = await prisma.learner.findUnique({ where: { email } });
  const ok = learner?.passwordHash ? await verifyPassword(password, learner.passwordHash) : false;
  // One message for both failures, so the form never reveals which emails have accounts.
  if (!learner || !ok) redirect("/login?error=invalid");

  await createSession(learner.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
