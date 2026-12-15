-- Rubrics for assignments: each assignment may have its own rubric of
-- criteria, each with scoring levels, and a teacher grading by rubric records
-- the level picked for each criterion of a student's work.

CREATE TABLE "RubricCriterion" (
    "id" SERIAL NOT NULL,
    "assignmentId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "RubricCriterion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RubricLevel" (
    "id" SERIAL NOT NULL,
    "criterionId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "points" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "RubricLevel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RubricScore" (
    "id" SERIAL NOT NULL,
    "workId" INTEGER NOT NULL,
    "criterionId" INTEGER NOT NULL,
    "levelId" INTEGER NOT NULL,
    "comment" TEXT,

    CONSTRAINT "RubricScore_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RubricCriterion_assignmentId_idx" ON "RubricCriterion"("assignmentId");
CREATE INDEX "RubricLevel_criterionId_idx" ON "RubricLevel"("criterionId");
CREATE UNIQUE INDEX "RubricScore_workId_criterionId_key" ON "RubricScore"("workId", "criterionId");
CREATE INDEX "RubricScore_criterionId_idx" ON "RubricScore"("criterionId");
CREATE INDEX "RubricScore_levelId_idx" ON "RubricScore"("levelId");

ALTER TABLE "RubricCriterion" ADD CONSTRAINT "RubricCriterion_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RubricLevel" ADD CONSTRAINT "RubricLevel_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "RubricCriterion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RubricScore" ADD CONSTRAINT "RubricScore_workId_fkey" FOREIGN KEY ("workId") REFERENCES "AssignmentWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RubricScore" ADD CONSTRAINT "RubricScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "RubricCriterion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RubricScore" ADD CONSTRAINT "RubricScore_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "RubricLevel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
