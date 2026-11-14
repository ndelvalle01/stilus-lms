import { prisma } from "./db";

// One built-in learner until real sign-in arrives in Milestone 6.
const EMAIL = "learner@localhost";

export function findDefaultLearner() {
  return prisma.learner.findUnique({ where: { email: EMAIL } });
}

export function getOrCreateDefaultLearner() {
  return prisma.learner.upsert({
    where: { email: EMAIL },
    update: {},
    create: { email: EMAIL, name: "Default Learner" },
  });
}
