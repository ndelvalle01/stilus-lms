-- CreateTable
CREATE TABLE "PageNote" (
    "id" SERIAL NOT NULL,
    "learnerId" INTEGER NOT NULL,
    "lessonId" INTEGER NOT NULL,
    "page" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PageNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PageNote_learnerId_lessonId_page_key" ON "PageNote"("learnerId", "lessonId", "page");

-- AddForeignKey
ALTER TABLE "PageNote" ADD CONSTRAINT "PageNote_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "Learner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageNote" ADD CONSTRAINT "PageNote_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
