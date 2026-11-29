-- AlterTable
ALTER TABLE "Learner" ADD COLUMN     "createdById" INTEGER;

-- AddForeignKey
ALTER TABLE "Learner" ADD CONSTRAINT "Learner_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Learner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
