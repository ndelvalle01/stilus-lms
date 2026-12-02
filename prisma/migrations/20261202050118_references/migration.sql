-- CreateEnum
CREATE TYPE "ReferenceKind" AS ENUM ('BOOK', 'ARTICLE', 'WEBSITE', 'VIDEO', 'OTHER');

-- CreateTable
CREATE TABLE "LessonReference" (
    "id" SERIAL NOT NULL,
    "lessonId" INTEGER NOT NULL,
    "kind" "ReferenceKind" NOT NULL DEFAULT 'OTHER',
    "title" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "details" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonReference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonReference_lessonId_idx" ON "LessonReference"("lessonId");

-- AddForeignKey
ALTER TABLE "LessonReference" ADD CONSTRAINT "LessonReference_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonReference" ADD CONSTRAINT "LessonReference_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Learner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
