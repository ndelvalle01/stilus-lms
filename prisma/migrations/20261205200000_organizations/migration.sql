-- Organizations: one tenant of the site each. Every existing account, classroom,
-- department, college, university, authored exam and added reference is given
-- to a first "home" organization, so nothing changes for the people already
-- using the site.

-- CreateTable
CREATE TABLE "Organization" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "isHome" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- The home organization. Its id is used to fill the new columns below.
INSERT INTO "Organization" ("name", "isHome") VALUES ('Stilus LMS', true);

-- CreateTable
CREATE TABLE "DepartmentCourse" (
    "departmentId" INTEGER NOT NULL,
    "courseId" INTEGER NOT NULL,
    "organizationId" INTEGER NOT NULL,

    CONSTRAINT "DepartmentCourse_pkey" PRIMARY KEY ("departmentId","courseId")
);

-- AlterTable: add each column as optional, fill it, then require it.
ALTER TABLE "Learner" ADD COLUMN "organizationId" INTEGER;
ALTER TABLE "Classroom" ADD COLUMN "organizationId" INTEGER;
ALTER TABLE "Department" ADD COLUMN "organizationId" INTEGER;
ALTER TABLE "College" ADD COLUMN "organizationId" INTEGER;
ALTER TABLE "University" ADD COLUMN "organizationId" INTEGER;
ALTER TABLE "LessonReference" ADD COLUMN "organizationId" INTEGER;
ALTER TABLE "Assessment" ADD COLUMN "organizationId" INTEGER;

UPDATE "Learner" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1);
UPDATE "Classroom" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1);
UPDATE "Department" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1);
UPDATE "College" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1);
UPDATE "University" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1);
UPDATE "LessonReference" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1);
-- An exam someone wrote in the Exam Builder belongs to the home organization.
-- Exams and exercises that came with a book have no author and stay shared.
UPDATE "Assessment" SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "isHome" ORDER BY "id" LIMIT 1) WHERE "authorId" IS NOT NULL;

-- Each course's department moves from a column on the course to a row of its own.
INSERT INTO "DepartmentCourse" ("departmentId", "courseId", "organizationId")
SELECT c."departmentId", c."id", d."organizationId" FROM "Course" c JOIN "Department" d ON d."id" = c."departmentId";

ALTER TABLE "Learner" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Classroom" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Department" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "College" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "University" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "LessonReference" ALTER COLUMN "organizationId" SET NOT NULL;

-- DropForeignKey
ALTER TABLE "Course" DROP CONSTRAINT "Course_departmentId_fkey";

-- DropIndex
DROP INDEX "Course_departmentId_idx";

-- DropIndex
DROP INDEX "Classroom_code_key";

-- DropIndex
DROP INDEX "Department_name_key";

-- DropIndex
DROP INDEX "College_name_key";

-- DropIndex
DROP INDEX "University_name_key";

-- AlterTable
ALTER TABLE "Course" DROP COLUMN "departmentId";

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentCourse_organizationId_courseId_key" ON "DepartmentCourse"("organizationId", "courseId");

-- CreateIndex
CREATE INDEX "DepartmentCourse_courseId_idx" ON "DepartmentCourse"("courseId");

-- CreateIndex
CREATE INDEX "LessonReference_organizationId_idx" ON "LessonReference"("organizationId");

-- CreateIndex
CREATE INDEX "Assessment_organizationId_idx" ON "Assessment"("organizationId");

-- CreateIndex
CREATE INDEX "Learner_organizationId_idx" ON "Learner"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Classroom_organizationId_code_key" ON "Classroom"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Department_organizationId_name_key" ON "Department"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "College_organizationId_name_key" ON "College"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "University_organizationId_name_key" ON "University"("organizationId", "name");

-- AddForeignKey
ALTER TABLE "DepartmentCourse" ADD CONSTRAINT "DepartmentCourse_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepartmentCourse" ADD CONSTRAINT "DepartmentCourse_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepartmentCourse" ADD CONSTRAINT "DepartmentCourse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonReference" ADD CONSTRAINT "LessonReference_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Learner" ADD CONSTRAINT "Learner_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "College" ADD CONSTRAINT "College_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "University" ADD CONSTRAINT "University_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
