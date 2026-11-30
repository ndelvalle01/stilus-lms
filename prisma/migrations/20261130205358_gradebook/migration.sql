-- CreateTable
CREATE TABLE "ClassroomExamWeight" (
    "id" SERIAL NOT NULL,
    "classroomId" INTEGER NOT NULL,
    "assessmentId" INTEGER NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ClassroomExamWeight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClassroomExamWeight_assessmentId_idx" ON "ClassroomExamWeight"("assessmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ClassroomExamWeight_classroomId_assessmentId_key" ON "ClassroomExamWeight"("classroomId", "assessmentId");

-- AddForeignKey
ALTER TABLE "ClassroomExamWeight" ADD CONSTRAINT "ClassroomExamWeight_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassroomExamWeight" ADD CONSTRAINT "ClassroomExamWeight_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
