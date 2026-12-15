# Stilus LMS data model

Logical and physical models of the Stilus LMS database. Both are generated from `prisma/schema.prisma` by `scripts/build-data-model.py`, so every entity, column, key and relationship here is one that exists in the build.

| Baseline | Migrations | Tables | Columns | Foreign keys | Enum types | Engine |
|---|---|---|---|---|---|---|
| non_commercial_courses migration, 5 Dec 2026 | 27 | 39 | 273 | 78 | 5 | PostgreSQL via Prisma 7 |

© 2026 Stilus Technologies LLC. Data model design. Distributed with Stilus LMS under the GNU AGPL 3.0. Each diagram carries the same notice.

A browsable copy of both models on one page is in [`data-model/index.html`](data-model/index.html). Download it and open it in a browser.

## Contents

- [Logical data model](#logical-data-model)
- [Physical data model](#physical-data-model)
- [Enum types](#enum-types)
- [Findings](#findings)

## Logical data model

The logical model names the things Stilus keeps track of and how they relate, without database detail. The 39 entities fall into six subject areas.

![Six subject areas and the foreign keys that cross between them](data-model/subject-areas.svg)

Arrows point from the area that holds the foreign key to the area it refers to.

**Notation.** `ID` identifier. `AK` alternate key, unique on its own or within its parent or organization. Crow's foot: many. Double bar: exactly one. Circle: optional. Dashed line: the child may exist without the parent. Dashed box: an entity from another subject area. `→ Entity: role`: a relationship listed in the box, not drawn; relationships to Learner and Organization are listed this way wherever those sit in another area.

Read each line from parent to child: a Course *is divided into* many Modules.

### Course content

The textbook, broken into chapters and lessons, plus the material teachers add around it.

![Course content logical diagram](data-model/logical-content.svg)

| Entity | Definition |
|---|---|
| Course | A textbook offered as a course, with its credit line, pass mark and whether its licence forbids commercial use. |
| Lesson Plan | A leader's plan for one study session, covering a run of chapters. |
| Module | A chapter, or study unit, of a course. |
| Lesson | One section of a chapter: the reading itself. |
| Lesson Reference | A further-reading item a teacher adds to a lesson, seen by that teacher's organization. |

### Assessment

Exercises and exams, their questions, and every answer a learner gives.

![Assessment logical diagram](data-model/logical-assessment.svg)

| Entity | Definition |
|---|---|
| Assessment | A lesson exercise or a chapter exam, with its review status. Supplied with a book, or written by one organization. |
| Question | A multiple-choice question in an assessment. |
| Choice | One answer option for a question. |
| Attempt | One sitting of an exam by a learner. Every attempt is kept. |
| Response | The choice a learner picked for one question in an attempt. |
| Exercise Result | A learner's latest and best score on an exercise. |

### Accounts and access

The organizations on the site, who can sign in, what role they hold, and which courses they may open.

![Accounts and access logical diagram](data-model/logical-accounts.svg)

| Entity | Definition |
|---|---|
| Organization | A church, school or other body using the site. It owns its people, classrooms and results; one is marked as home and runs the site. |
| Learner | Any account: student, teacher, admin, chair, dean or president. Belongs to one organization. |
| Session | A signed-in browser session. |
| Enrollment | A course assigned to a learner. |
| Entitlement | The create, read, update, delete and assign permissions of a role on a resource. |
| Sign In Attempt | A failed sign-in, kept briefly for rate limiting. |

### Study activity

What each learner does inside a lesson: progress, place, highlights, bookmarks and notes.

![Study activity logical diagram](data-model/logical-study.svg)

| Entity | Definition |
|---|---|
| Lesson Progress | A lesson a learner has completed. |
| Lesson Visit | The page a learner last had open in a lesson. |
| Highlight | A passage a learner marked, with an optional note. |
| Bookmark | A page a learner bookmarked. |
| Page Note | A learner's note on one page of a lesson. |

### Classroom

One run of one course: roster, gradebook weights, assignments and their rubrics, syllabus, announcements and forum.

![Classroom logical diagram](data-model/logical-classroom.svg)

| Entity | Definition |
|---|---|
| Classroom | One run of one course: teacher, roster, dates and final results. |
| Classroom Student | A student's seat in a classroom, with final results once it closes. |
| Classroom Exam Weight | How much one exam counts toward the grade in one classroom. |
| Assignment | Written work a teacher sets from a lesson, with open and due dates. |
| Assignment Work | One student's answer to an assignment, with grade and feedback. |
| Rubric Criterion | One thing an assignment's rubric judges, in order. |
| Rubric Level | One scoring level of a rubric criterion, with its points. |
| Rubric Score | The level a teacher gave one criterion when grading one student's work. |
| Syllabus | The teacher-written parts of a classroom's syllabus. |
| Announcement | A notice a teacher posts to a classroom. |
| Forum Thread | A topic in a classroom's forum, which may be tagged to a chapter. |
| Forum Post | A message in a forum thread. |
| Forum Visit | When a person last opened a classroom's forum. |

### Campus

Each organization's roll-up above a course: department, college, university.

![Campus logical diagram](data-model/logical-campus.svg)

| Entity | Definition |
|---|---|
| University | Groups colleges. Top of the roll-up; holds the statements every syllabus carries. |
| College | Groups departments. Led by a dean. |
| Department | Groups courses within one organization. Led by a chair. |
| Department Course | A course's place in one of an organization's departments. Each organization files a course at most once. |

### All relationships

| Parent | Relationship | Child | Cardinality | Child area |
|---|---|---|---|---|
| Course | is taught with | Lesson Plan | one to zero or many | Course content |
| Course | is divided into | Module | one to zero or many | Course content |
| Module | contains | Lesson | one to zero or many | Course content |
| Lesson | lists | Lesson Reference | one to zero or many | Course content |
| Learner | adds | Lesson Reference | zero or one to zero or many | Course content |
| Organization | owns | Lesson Reference | one to zero or many | Course content |
| Module | is tested by | Assessment | one to zero or many | Assessment |
| Lesson | is practised in | Assessment | zero or one to zero or many | Assessment |
| Learner | authors | Assessment | zero or one to zero or many | Assessment |
| Learner | verifies | Assessment | zero or one to zero or many | Assessment |
| Organization | owns | Assessment | zero or one to zero or many | Assessment |
| Assessment | asks | Question | one to zero or many | Assessment |
| Lesson | is source of | Question | zero or one to zero or many | Assessment |
| Learner | verifies | Question | zero or one to zero or many | Assessment |
| Question | offers | Choice | one to zero or many | Assessment |
| Learner | makes | Attempt | one to zero or many | Assessment |
| Assessment | is sat in | Attempt | one to zero or many | Assessment |
| Attempt | records | Response | one to zero or many | Assessment |
| Question | is answered by | Response | one to zero or many | Assessment |
| Choice | is picked in | Response | one to zero or many | Assessment |
| Learner | earns | Exercise Result | one to zero or many | Assessment |
| Assessment | yields | Exercise Result | one to zero or many | Assessment |
| Learner | creates | Learner | zero or one to zero or many | Accounts and access |
| Organization | has | Learner | one to zero or many | Accounts and access |
| Learner | opens | Session | one to zero or many | Accounts and access |
| Learner | holds | Enrollment | one to zero or many | Accounts and access |
| Course | is assigned by | Enrollment | one to zero or many | Accounts and access |
| Learner | completes | Lesson Progress | one to zero or many | Study activity |
| Lesson | is completed in | Lesson Progress | one to zero or many | Study activity |
| Learner | resumes | Lesson Visit | one to zero or many | Study activity |
| Lesson | is resumed in | Lesson Visit | one to zero or many | Study activity |
| Learner | marks | Highlight | one to zero or many | Study activity |
| Lesson | is marked in | Highlight | one to zero or many | Study activity |
| Learner | saves | Bookmark | one to zero or many | Study activity |
| Lesson | is saved in | Bookmark | one to zero or many | Study activity |
| Learner | writes | Page Note | one to zero or many | Study activity |
| Lesson | is noted in | Page Note | one to zero or many | Study activity |
| Course | runs as | Classroom | one to zero or many | Classroom |
| Learner | teaches | Classroom | one to zero or many | Classroom |
| Learner | closes | Classroom | zero or one to zero or many | Classroom |
| Organization | owns | Classroom | one to zero or many | Classroom |
| Classroom | seats | Classroom Student | one to zero or many | Classroom |
| Learner | sits in | Classroom Student | one to zero or many | Classroom |
| Classroom | weights | Classroom Exam Weight | one to zero or many | Classroom |
| Assessment | is weighted by | Classroom Exam Weight | one to zero or many | Classroom |
| Classroom | sets | Assignment | one to zero or many | Classroom |
| Lesson | is basis of | Assignment | one to zero or many | Classroom |
| Learner | creates | Assignment | zero or one to zero or many | Classroom |
| Assignment | collects | Assignment Work | one to zero or many | Classroom |
| Learner | hands in | Assignment Work | one to zero or many | Classroom |
| Learner | grades | Assignment Work | zero or one to zero or many | Classroom |
| Assignment | is graded by | Rubric Criterion | one to zero or many | Classroom |
| Rubric Criterion | is scored in | Rubric Level | one to zero or many | Classroom |
| Assignment Work | is scored by | Rubric Score | one to zero or many | Classroom |
| Rubric Criterion | is given for | Rubric Score | one to zero or many | Classroom |
| Rubric Level | is picked in | Rubric Score | one to zero or many | Classroom |
| Classroom | publishes | Syllabus | one to zero or one | Classroom |
| Learner | edits | Syllabus | zero or one to zero or many | Classroom |
| Classroom | posts | Announcement | one to zero or many | Classroom |
| Learner | writes | Announcement | zero or one to zero or many | Classroom |
| Classroom | hosts | Forum Thread | one to zero or many | Classroom |
| Module | is topic of | Forum Thread | zero or one to zero or many | Classroom |
| Learner | starts | Forum Thread | zero or one to zero or many | Classroom |
| Forum Thread | contains | Forum Post | one to zero or many | Classroom |
| Learner | writes | Forum Post | zero or one to zero or many | Classroom |
| Classroom | tracks | Forum Visit | one to zero or many | Classroom |
| Learner | makes | Forum Visit | one to zero or many | Classroom |
| Learner | presides over | University | zero or one to zero or many | Campus |
| Organization | owns | University | one to zero or many | Campus |
| Learner | is dean of | College | zero or one to zero or many | Campus |
| University | groups | College | zero or one to zero or many | Campus |
| Organization | owns | College | one to zero or many | Campus |
| Learner | chairs | Department | zero or one to zero or many | Campus |
| College | groups | Department | zero or one to zero or many | Campus |
| Organization | owns | Department | one to zero or many | Campus |
| Department | files | Department Course | one to zero or many | Campus |
| Course | is filed in | Department Course | one to zero or many | Campus |
| Organization | owns | Department Course | one to zero or many | Campus |

## Physical data model

The physical model is the PostgreSQL schema that the Prisma migrations create. Table and column names keep Prisma's casing, so they are quoted identifiers in SQL: `SELECT "passMark" FROM "Course"`.

**Notation.** `PK` primary key. `FK` foreign key. `UK` in a unique index. *null*: the column allows NULL; all others are NOT NULL. `serial`: auto-incrementing integer. Dashed line: nullable foreign key. `→ Table: columns`: foreign keys listed in the box, not drawn.

**Conventions.** Every table has a surrogate `id` primary key (serial), except Session, whose id is a text token and DepartmentCourse, whose key is its pair of foreign keys. Timestamps are stored as `timestamp(3)`. Every foreign key updates on cascade.

### Course content tables

![Course content physical diagram](data-model/physical-content.svg)

#### Course

A textbook offered as a course, with its credit line, pass mark and whether its licence forbids commercial use.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `slug` | `text` | no |  |  |  |
| `title` | `text` | no |  |  |  |
| `sourceBook` | `text` | no |  |  |  |
| `license` | `text` | no |  |  |  |
| `attributionUrl` | `text` | no |  |  |  |
| `publisher` | `text` | no | `'OpenStax'` |  | who the text is by; decides how the course is credited |
| `passMark` | `integer` | no | `70` |  | percent an exam's best score must reach to count as passed |
| `nonCommercial` | `boolean` | no | `false` |  | its licence forbids commercial use; shown only to organizations cleared for such books |

Indexes:

- `Course_pkey` primary key (id)
- `Course_slug_key` unique (slug)

#### LessonPlan

A leader's plan for one study session, covering a run of chapters.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `courseId` | `integer` | no |  | FK → Course.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  |  |
| `title` | `text` | no |  |  |  |
| `fromChapter` | `integer` | no |  |  |  |
| `toChapter` | `integer` | no |  |  |  |
| `plan` | `jsonb` | no |  |  |  |
| `updatedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  | set on every update |

Indexes:

- `LessonPlan_pkey` primary key (id)
- `LessonPlan_courseId_position_key` unique (courseId, position)

#### Module

A chapter, or study unit, of a course.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `courseId` | `integer` | no |  | FK → Course.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  |  |
| `title` | `text` | no |  |  |  |

Indexes:

- `Module_pkey` primary key (id)
- `Module_courseId_position_key` unique (courseId, position)

#### Lesson

One section of a chapter: the reading itself.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `moduleId` | `integer` | no |  | FK → Module.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  |  |
| `title` | `text` | no |  |  |  |
| `sourceUrl` | `text` | no |  |  |  |
| `content` | `text` | no |  |  |  |
| `summary` | `jsonb` | yes |  |  |  |
| `searchText` | `text` | no | `''` |  |  |

Indexes:

- `Lesson_pkey` primary key (id)
- `Lesson_moduleId_position_key` unique (moduleId, position)

#### LessonReference

A further-reading item a teacher adds to a lesson, seen by that teacher's organization.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `kind` | `"ReferenceKind"` | no | `'OTHER'` |  |  |
| `title` | `text` | no |  |  |  |
| `author` | `text` | no | `''` |  |  |
| `details` | `text` | no | `''` |  | publisher, journal, year, pages |
| `url` | `text` | no | `''` |  |  |
| `note` | `text` | no | `''` |  | why it is worth reading |
| `createdById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `updatedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  | set on every update |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete CASCADE |  |

Indexes:

- `LessonReference_pkey` primary key (id)
- `LessonReference_lessonId_idx` index (lessonId)
- `LessonReference_createdById_idx` index (createdById)
- `LessonReference_organizationId_idx` index (organizationId)

### Assessment tables

![Assessment physical diagram](data-model/physical-assessment.svg)

#### Assessment

A lesson exercise or a chapter exam, with its review status. Supplied with a book, or written by one organization.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `kind` | `"AssessmentKind"` | no |  |  |  |
| `title` | `text` | no |  |  |  |
| `moduleId` | `integer` | no |  | FK → Module.id, on delete CASCADE |  |
| `lessonId` | `integer` | yes |  | FK → Lesson.id, on delete SET NULL |  |
| `timeLimitMinutes` | `integer` | yes |  |  |  |
| `status` | `"ExamStatus"` | no | `'PUBLISHED'` |  |  |
| `authorId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `verifiedById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `verifiedAt` | `timestamp(3)` | yes |  |  |  |
| `publishedAt` | `timestamp(3)` | yes |  |  |  |
| `reviewNote` | `text` | yes |  |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `updatedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  | set on every update |
| `organizationId` | `integer` | yes |  | FK → Organization.id, on delete CASCADE | null for the exams and exercises supplied with a book, which every organization shares |

Indexes:

- `Assessment_pkey` primary key (id)
- `Assessment_organizationId_idx` index (organizationId)
- `Assessment_moduleId_idx` index (moduleId)
- `Assessment_lessonId_idx` index (lessonId)
- `Assessment_authorId_idx` index (authorId)
- `Assessment_verifiedById_idx` index (verifiedById)

#### Question

A multiple-choice question in an assessment.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `assessmentId` | `integer` | no |  | FK → Assessment.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  |  |
| `prompt` | `text` | no |  |  |  |
| `explanation` | `text` | yes |  |  |  |
| `sourceLessonId` | `integer` | yes |  | FK → Lesson.id, on delete SET NULL |  |
| `verifiedById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `verifiedAt` | `timestamp(3)` | yes |  |  |  |

Indexes:

- `Question_pkey` primary key (id)
- `Question_assessmentId_position_key` unique (assessmentId, position)
- `Question_sourceLessonId_idx` index (sourceLessonId)
- `Question_verifiedById_idx` index (verifiedById)

#### Choice

One answer option for a question.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `questionId` | `integer` | no |  | FK → Question.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  |  |
| `text` | `text` | no |  |  |  |
| `isCorrect` | `boolean` | no | `false` |  |  |

Indexes:

- `Choice_pkey` primary key (id)
- `Choice_questionId_position_key` unique (questionId, position)

#### Attempt

One sitting of an exam by a learner. Every attempt is kept.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `assessmentId` | `integer` | no |  | FK → Assessment.id, on delete CASCADE |  |
| `startedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `submittedAt` | `timestamp(3)` | yes |  |  |  |
| `score` | `double precision` | yes |  |  |  |

Indexes:

- `Attempt_pkey` primary key (id)
- `Attempt_learnerId_idx` index (learnerId)
- `Attempt_assessmentId_idx` index (assessmentId)

#### Response

The choice a learner picked for one question in an attempt.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `attemptId` | `integer` | no |  | FK → Attempt.id, on delete CASCADE |  |
| `questionId` | `integer` | no |  | FK → Question.id, on delete RESTRICT |  |
| `choiceId` | `integer` | no |  | FK → Choice.id, on delete RESTRICT |  |

Indexes:

- `Response_pkey` primary key (id)
- `Response_attemptId_questionId_key` unique (attemptId, questionId)
- `Response_questionId_idx` index (questionId)
- `Response_choiceId_idx` index (choiceId)

#### ExerciseResult

A learner's latest and best score on an exercise.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `assessmentId` | `integer` | no |  | FK → Assessment.id, on delete CASCADE |  |
| `latestScore` | `double precision` | no |  |  |  |
| `bestScore` | `double precision` | no |  |  |  |
| `completions` | `integer` | no | `1` |  |  |
| `updatedAt` | `timestamp(3)` | no |  |  | set on every update |

Indexes:

- `ExerciseResult_pkey` primary key (id)
- `ExerciseResult_learnerId_assessmentId_key` unique (learnerId, assessmentId)
- `ExerciseResult_assessmentId_idx` index (assessmentId)

### Accounts and access tables

![Accounts and access physical diagram](data-model/physical-accounts.svg)

#### Organization

A church, school or other body using the site. It owns its people, classrooms and results; one is marked as home and runs the site.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `name` | `text` | no |  |  |  |
| `isHome` | `boolean` | no | `false` |  | the organization that runs the site; its Admin is the platform Admin |
| `nonCommercialUse` | `boolean` | no | `false` |  | may use courses whose licence forbids commercial use |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `Organization_pkey` primary key (id)

#### Learner

Any account: student, teacher, admin, chair, dean or president. Belongs to one organization.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `email` | `text` | no |  |  |  |
| `name` | `text` | no |  |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `passwordHash` | `text` | yes |  |  |  |
| `role` | `"Role"` | no | `'LEARNER'` |  |  |
| `createdById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `mustChangePassword` | `boolean` | no | `false` |  | true while the password is one someone else chose |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete RESTRICT |  |

Indexes:

- `Learner_pkey` primary key (id)
- `Learner_email_key` unique (email)
- `Learner_createdById_idx` index (createdById)
- `Learner_organizationId_idx` index (organizationId)

#### Session

A signed-in browser session.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `text` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `expiresAt` | `timestamp(3)` | no |  |  |  |

Indexes:

- `Session_pkey` primary key (id)
- `Session_learnerId_idx` index (learnerId)

#### Enrollment

A course assigned to a learner.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `courseId` | `integer` | no |  | FK → Course.id, on delete CASCADE |  |
| `enrolledAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `Enrollment_pkey` primary key (id)
- `Enrollment_learnerId_courseId_key` unique (learnerId, courseId)
- `Enrollment_courseId_idx` index (courseId)

#### Entitlement

The create, read, update, delete and assign permissions of a role on a resource.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `role` | `"Role"` | no |  |  |  |
| `resource` | `text` | no |  |  |  |
| `canCreate` | `boolean` | no | `false` |  |  |
| `canRead` | `boolean` | no | `false` |  |  |
| `canUpdate` | `boolean` | no | `false` |  |  |
| `canDelete` | `boolean` | no | `false` |  |  |
| `canAssign` | `boolean` | no | `false` |  |  |

Indexes:

- `Entitlement_pkey` primary key (id)
- `Entitlement_role_resource_key` unique (role, resource)

#### SignInAttempt

A failed sign-in, kept briefly for rate limiting.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `key` | `text` | no |  |  | "email:<address>", "ip:<address>" or "account:<id>" |
| `at` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `SignInAttempt_pkey` primary key (id)
- `SignInAttempt_key_at_idx` index (key, at)

### Study activity tables

![Study activity physical diagram](data-model/physical-study.svg)

#### LessonProgress

A lesson a learner has completed.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `completedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `LessonProgress_pkey` primary key (id)
- `LessonProgress_learnerId_lessonId_key` unique (learnerId, lessonId)
- `LessonProgress_lessonId_idx` index (lessonId)

#### LessonVisit

The page a learner last had open in a lesson.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `page` | `integer` | no | `1` |  |  |
| `updatedAt` | `timestamp(3)` | no |  |  | set on every update |

Indexes:

- `LessonVisit_pkey` primary key (id)
- `LessonVisit_learnerId_lessonId_key` unique (learnerId, lessonId)
- `LessonVisit_learnerId_updatedAt_idx` index (learnerId, updatedAt)
- `LessonVisit_lessonId_idx` index (lessonId)

#### Highlight

A passage a learner marked, with an optional note.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `page` | `integer` | no |  |  |  |
| `startOffset` | `integer` | no |  |  |  |
| `endOffset` | `integer` | no |  |  |  |
| `quote` | `text` | no |  |  |  |
| `note` | `text` | yes |  |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `updatedAt` | `timestamp(3)` | no |  |  | set on every update |

Indexes:

- `Highlight_pkey` primary key (id)
- `Highlight_learnerId_lessonId_idx` index (learnerId, lessonId)
- `Highlight_lessonId_idx` index (lessonId)

#### Bookmark

A page a learner bookmarked.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `page` | `integer` | no |  |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `Bookmark_pkey` primary key (id)
- `Bookmark_learnerId_lessonId_page_key` unique (learnerId, lessonId, page)
- `Bookmark_lessonId_idx` index (lessonId)

#### PageNote

A learner's note on one page of a lesson.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `page` | `integer` | no |  |  |  |
| `body` | `text` | no |  |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `updatedAt` | `timestamp(3)` | no |  |  | set on every update |

Indexes:

- `PageNote_pkey` primary key (id)
- `PageNote_learnerId_lessonId_page_key` unique (learnerId, lessonId, page)
- `PageNote_lessonId_idx` index (lessonId)

### Classroom tables

![Classroom physical diagram](data-model/physical-classroom.svg)

#### Classroom

One run of one course: teacher, roster, dates and final results.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `code` | `text` | yes |  |  | the classroom ID shown to people, such as ASTR-2701-02; unique within its organization |
| `name` | `text` | no |  |  |  |
| `courseId` | `integer` | no |  | FK → Course.id, on delete CASCADE |  |
| `teacherId` | `integer` | no |  | FK → Learner.id, on delete RESTRICT |  |
| `startDate` | `date` | no |  |  |  |
| `endDate` | `date` | no |  |  |  |
| `status` | `"ClassroomStatus"` | no | `'OPEN'` |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `closedAt` | `timestamp(3)` | yes |  |  |  |
| `closedById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `finalClassSize` | `integer` | yes |  |  | students on the roster when the classroom was closed |
| `classAverage` | `double precision` | yes |  |  | end of class average: the mean of the students' end of course averages |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete CASCADE |  |

Indexes:

- `Classroom_pkey` primary key (id)
- `Classroom_organizationId_code_key` unique (organizationId, code)
- `Classroom_courseId_idx` index (courseId)
- `Classroom_teacherId_idx` index (teacherId)
- `Classroom_closedById_idx` index (closedById)

#### ClassroomStudent

A student's seat in a classroom, with final results once it closes.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `registeredAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `grantedAccess` | `boolean` | no | `false` |  | true when registering is what assigned the course to the student |
| `finalAverage` | `double precision` | yes |  |  | end of course average: the student's exam score for the course at closing |
| `finalExamsTaken` | `integer` | yes |  |  |  |
| `finalExamsPassed` | `integer` | yes |  |  |  |
| `announcementsSeenAt` | `timestamp(3)` | yes |  |  | when the student last opened the classroom's announcements |

Indexes:

- `ClassroomStudent_pkey` primary key (id)
- `ClassroomStudent_classroomId_learnerId_key` unique (classroomId, learnerId)
- `ClassroomStudent_learnerId_idx` index (learnerId)

#### ClassroomExamWeight

How much one exam counts toward the grade in one classroom.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `assessmentId` | `integer` | no |  | FK → Assessment.id, on delete CASCADE |  |
| `weight` | `double precision` | no |  |  |  |

Indexes:

- `ClassroomExamWeight_pkey` primary key (id)
- `ClassroomExamWeight_classroomId_assessmentId_key` unique (classroomId, assessmentId)
- `ClassroomExamWeight_assessmentId_idx` index (assessmentId)

#### Assignment

Written work a teacher sets from a lesson, with open and due dates.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `lessonId` | `integer` | no |  | FK → Lesson.id, on delete CASCADE |  |
| `title` | `text` | no |  |  |  |
| `instructions` | `text` | no |  |  |  |
| `opensAt` | `timestamp(3)` | no |  |  |  |
| `dueAt` | `timestamp(3)` | no |  |  |  |
| `weight` | `double precision` | no | `1` |  |  |
| `createdById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `updatedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  | set on every update |

Indexes:

- `Assignment_pkey` primary key (id)
- `Assignment_classroomId_idx` index (classroomId)
- `Assignment_lessonId_idx` index (lessonId)
- `Assignment_createdById_idx` index (createdById)

#### AssignmentWork

One student's answer to an assignment, with grade and feedback.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `assignmentId` | `integer` | no |  | FK → Assignment.id, on delete CASCADE |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `answer` | `text` | no | `''` |  |  |
| `submittedAt` | `timestamp(3)` | yes |  |  | when it was handed in; null while it is still a draft |
| `score` | `double precision` | yes |  |  | percent, 0 to 100; null until graded |
| `feedback` | `text` | yes |  |  |  |
| `gradedAt` | `timestamp(3)` | yes |  |  |  |
| `gradedById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |

Indexes:

- `AssignmentWork_pkey` primary key (id)
- `AssignmentWork_assignmentId_learnerId_key` unique (assignmentId, learnerId)
- `AssignmentWork_learnerId_idx` index (learnerId)
- `AssignmentWork_gradedById_idx` index (gradedById)

#### RubricCriterion

One thing an assignment's rubric judges, in order.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `assignmentId` | `integer` | no |  | FK → Assignment.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  | order on the page, from 1 |
| `title` | `text` | no |  |  |  |
| `description` | `text` | no | `''` |  |  |

Indexes:

- `RubricCriterion_pkey` primary key (id)
- `RubricCriterion_assignmentId_idx` index (assignmentId)

#### RubricLevel

One scoring level of a rubric criterion, with its points.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `criterionId` | `integer` | no |  | FK → RubricCriterion.id, on delete CASCADE |  |
| `position` | `integer` | no |  |  | order on the page, from 1 |
| `label` | `text` | no |  |  |  |
| `description` | `text` | no | `''` |  |  |
| `points` | `double precision` | no |  |  |  |

Indexes:

- `RubricLevel_pkey` primary key (id)
- `RubricLevel_criterionId_idx` index (criterionId)

#### RubricScore

The level a teacher gave one criterion when grading one student's work.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `workId` | `integer` | no |  | FK → AssignmentWork.id, on delete CASCADE |  |
| `criterionId` | `integer` | no |  | FK → RubricCriterion.id, on delete CASCADE |  |
| `levelId` | `integer` | no |  | FK → RubricLevel.id, on delete CASCADE |  |
| `comment` | `text` | yes |  |  |  |

Indexes:

- `RubricScore_pkey` primary key (id)
- `RubricScore_workId_criterionId_key` unique (workId, criterionId)
- `RubricScore_criterionId_idx` index (criterionId)
- `RubricScore_levelId_idx` index (levelId)

#### Syllabus

The teacher-written parts of a classroom's syllabus.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `description` | `text` | no | `''` |  |  |
| `outcomes` | `text` | no | `''` |  | one learning outcome per line |
| `contact` | `text` | no | `''` |  |  |
| `officeHours` | `text` | no | `''` |  |  |
| `materials` | `text` | no | `''` |  | anything needed beyond the course's book |
| `gradingScale` | `text` | no | `''` |  |  |
| `policies` | `text` | no | `''` |  |  |
| `publishedAt` | `timestamp(3)` | yes |  |  |  |
| `updatedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  | set on every update |
| `updatedById` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |

Indexes:

- `Syllabus_pkey` primary key (id)
- `Syllabus_classroomId_key` unique (classroomId)
- `Syllabus_updatedById_idx` index (updatedById)

#### Announcement

A notice a teacher posts to a classroom.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `title` | `text` | no |  |  |  |
| `body` | `text` | no |  |  |  |
| `pinned` | `boolean` | no | `false` |  |  |
| `authorId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `updatedAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  | set on every update |

Indexes:

- `Announcement_pkey` primary key (id)
- `Announcement_classroomId_createdAt_idx` index (classroomId, createdAt)
- `Announcement_authorId_idx` index (authorId)

#### ForumThread

A topic in a classroom's forum, which may be tagged to a chapter.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `moduleId` | `integer` | yes |  | FK → Module.id, on delete SET NULL | the chapter the thread is about, when one was chosen |
| `title` | `text` | no |  |  |  |
| `pinned` | `boolean` | no | `false` |  |  |
| `locked` | `boolean` | no | `false` |  |  |
| `authorId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `lastPostAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `ForumThread_pkey` primary key (id)
- `ForumThread_classroomId_lastPostAt_idx` index (classroomId, lastPostAt)
- `ForumThread_moduleId_idx` index (moduleId)
- `ForumThread_authorId_idx` index (authorId)

#### ForumPost

A message in a forum thread.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `threadId` | `integer` | no |  | FK → ForumThread.id, on delete CASCADE |  |
| `authorId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `body` | `text` | no |  |  |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `editedAt` | `timestamp(3)` | yes |  |  |  |

Indexes:

- `ForumPost_pkey` primary key (id)
- `ForumPost_threadId_createdAt_idx` index (threadId, createdAt)
- `ForumPost_authorId_idx` index (authorId)

#### ForumVisit

When a person last opened a classroom's forum.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `classroomId` | `integer` | no |  | FK → Classroom.id, on delete CASCADE |  |
| `learnerId` | `integer` | no |  | FK → Learner.id, on delete CASCADE |  |
| `seenAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |

Indexes:

- `ForumVisit_pkey` primary key (id)
- `ForumVisit_classroomId_learnerId_key` unique (classroomId, learnerId)
- `ForumVisit_learnerId_idx` index (learnerId)

### Campus tables

![Campus physical diagram](data-model/physical-campus.svg)

#### University

Groups colleges. Top of the roll-up; holds the statements every syllabus carries.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `name` | `text` | no |  |  | unique within its organization |
| `presidentId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `syllabusStatements` | `text` | no | `''` |  | statements every syllabus in this university carries |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete CASCADE |  |

Indexes:

- `University_pkey` primary key (id)
- `University_organizationId_name_key` unique (organizationId, name)
- `University_presidentId_idx` index (presidentId)

#### College

Groups departments. Led by a dean.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `name` | `text` | no |  |  | unique within its organization |
| `deanId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `universityId` | `integer` | yes |  | FK → University.id, on delete SET NULL |  |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete CASCADE |  |

Indexes:

- `College_pkey` primary key (id)
- `College_organizationId_name_key` unique (organizationId, name)
- `College_deanId_idx` index (deanId)
- `College_universityId_idx` index (universityId)

#### Department

Groups courses within one organization. Led by a chair.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `id` | `serial` | no |  | PK |  |
| `name` | `text` | no |  |  | unique within its organization |
| `headId` | `integer` | yes |  | FK → Learner.id, on delete SET NULL |  |
| `createdAt` | `timestamp(3)` | no | `CURRENT_TIMESTAMP` |  |  |
| `collegeId` | `integer` | yes |  | FK → College.id, on delete SET NULL |  |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete CASCADE |  |

Indexes:

- `Department_pkey` primary key (id)
- `Department_organizationId_name_key` unique (organizationId, name)
- `Department_headId_idx` index (headId)
- `Department_collegeId_idx` index (collegeId)

#### DepartmentCourse

A course's place in one of an organization's departments. Each organization files a course at most once.

| Column | Type | Null | Default | Key | Note |
|---|---|---|---|---|---|
| `departmentId` | `integer` | no |  | PK; FK → Department.id, on delete CASCADE |  |
| `courseId` | `integer` | no |  | PK; FK → Course.id, on delete CASCADE |  |
| `organizationId` | `integer` | no |  | FK → Organization.id, on delete CASCADE |  |

Indexes:

- `DepartmentCourse_pkey` primary key (departmentId, courseId)
- `DepartmentCourse_organizationId_courseId_key` unique (organizationId, courseId)
- `DepartmentCourse_courseId_idx` index (courseId)

## Enum types

| Type | Values | Used by |
|---|---|---|
| `"AssessmentKind"` | EXERCISE, EXAM | Assessment.kind |
| `"ReferenceKind"` | BOOK, ARTICLE, WEBSITE, VIDEO, OTHER | LessonReference.kind |
| `"Role"` | LEARNER, TEACHER, ADMIN, CHAIR, DEAN, PRESIDENT | Entitlement.role, Learner.role |
| `"ExamStatus"` | DRAFT, IN_REVIEW, VERIFIED, PUBLISHED, RETIRED | Assessment.status |
| `"ClassroomStatus"` | OPEN, CLOSED | Classroom.status |

## Findings

1. **Every foreign key column is indexed.** Each one leads a unique index, is the first column of the primary key, or has an index of its own.
2. **Organizations are kept apart by the application, not by the database.** Seven tables carry `organizationId` and the rest reach it through a parent. The filter in `lib/db.ts` adds the organization to every query; PostgreSQL row-level security is not used, so a query written outside that filter is not narrowed.
3. **An email address is unique across the whole site** (`Learner_email_key`), not within an organization, so one address cannot hold accounts in two organizations.
4. **Assessment.organizationId allows NULL on purpose.** An empty value marks an exam or exercise supplied with a book, which every organization sees.
5. **ForumThread.moduleId allows NULL.** The Forum form requires a chapter, but the database still accepts a thread without one.
6. **A classroom reaches its department through DepartmentCourse.** There is no Classroom to Department key: department, college and university roll-ups join through the course, using the row that files the course for the classroom's own organization.
7. **Deleting a Question or Choice is blocked once any Response uses it** (on delete RESTRICT), which protects exam history. Deleting a Course cascades to its classrooms and their results. Deleting an Organization is blocked while it has accounts (Learner.organizationId is RESTRICT).
8. **Course.nonCommercial and Organization.nonCommercialUse work as a pair.** A marked course is hidden from an organization whose switch is off; this too is enforced in `lib/db.ts`.
