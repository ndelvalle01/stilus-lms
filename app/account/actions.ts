"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";

export async function register(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name || !email.includes("@")) redirect("/register?error=fields");
  if (password.length < 8) redirect("/register?error=password");
  if (await prisma.learner.findUnique({ where: { email } })) redirect("/register?error=taken");

  const learner = await prisma.learner.create({
    data: { name, email, passwordHash: await hashPassword(password) },
  });
  await createSession(learner.id);
  redirect("/");
}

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
  redirect("/");
}
