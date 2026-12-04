-- CreateIndex
CREATE INDEX "LessonReference_createdById_idx" ON "LessonReference"("createdById");

-- CreateIndex
CREATE INDEX "Assessment_moduleId_idx" ON "Assessment"("moduleId");

-- CreateIndex
CREATE INDEX "Assessment_lessonId_idx" ON "Assessment"("lessonId");

-- CreateIndex
CREATE INDEX "Assessment_authorId_idx" ON "Assessment"("authorId");

-- CreateIndex
CREATE INDEX "Assessment_verifiedById_idx" ON "Assessment"("verifiedById");

-- CreateIndex
CREATE INDEX "Question_sourceLessonId_idx" ON "Question"("sourceLessonId");

-- CreateIndex
CREATE INDEX "Question_verifiedById_idx" ON "Question"("verifiedById");

-- CreateIndex
CREATE INDEX "Learner_createdById_idx" ON "Learner"("createdById");

-- CreateIndex
CREATE INDEX "Enrollment_courseId_idx" ON "Enrollment"("courseId");

-- CreateIndex
CREATE INDEX "Attempt_learnerId_idx" ON "Attempt"("learnerId");

-- CreateIndex
CREATE INDEX "Attempt_assessmentId_idx" ON "Attempt"("assessmentId");

-- CreateIndex
CREATE INDEX "Response_questionId_idx" ON "Response"("questionId");

-- CreateIndex
CREATE INDEX "Response_choiceId_idx" ON "Response"("choiceId");

-- CreateIndex
CREATE INDEX "Session_learnerId_idx" ON "Session"("learnerId");

-- CreateIndex
CREATE INDEX "LessonProgress_lessonId_idx" ON "LessonProgress"("lessonId");

-- CreateIndex
CREATE INDEX "ExerciseResult_assessmentId_idx" ON "ExerciseResult"("assessmentId");

-- CreateIndex
CREATE INDEX "LessonVisit_lessonId_idx" ON "LessonVisit"("lessonId");

-- CreateIndex
CREATE INDEX "Highlight_lessonId_idx" ON "Highlight"("lessonId");

-- CreateIndex
CREATE INDEX "Bookmark_lessonId_idx" ON "Bookmark"("lessonId");

-- CreateIndex
CREATE INDEX "PageNote_lessonId_idx" ON "PageNote"("lessonId");

-- CreateIndex
CREATE INDEX "Classroom_closedById_idx" ON "Classroom"("closedById");

-- CreateIndex
CREATE INDEX "ForumThread_moduleId_idx" ON "ForumThread"("moduleId");

-- CreateIndex
CREATE INDEX "ForumThread_authorId_idx" ON "ForumThread"("authorId");

-- CreateIndex
CREATE INDEX "ForumPost_authorId_idx" ON "ForumPost"("authorId");

-- CreateIndex
CREATE INDEX "ForumVisit_learnerId_idx" ON "ForumVisit"("learnerId");

-- CreateIndex
CREATE INDEX "Announcement_authorId_idx" ON "Announcement"("authorId");

-- CreateIndex
CREATE INDEX "Syllabus_updatedById_idx" ON "Syllabus"("updatedById");

-- CreateIndex
CREATE INDEX "Assignment_createdById_idx" ON "Assignment"("createdById");

-- CreateIndex
CREATE INDEX "AssignmentWork_gradedById_idx" ON "AssignmentWork"("gradedById");
