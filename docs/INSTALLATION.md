# Stilus LMS — Installation Guide

Nov 29, 2026 · Nelson Del Valle

> This copy in the repository is the current version of the guide, last updated on 2026-12-02.

## Purpose and audience

This guide takes a reviewer from an empty Linux machine to a running copy of Stilus LMS with courses, exams and practice sets loaded. It is written for the OpenStax team at Rice University, to support a technical review of the code.

Stilus LMS is a personal, non-commercial project built by Nelson Del Valle (Stilus Technologies LLC). The platform is active: it went live on DigitalOcean on 4 December 2026, on one application droplet with a managed PostgreSQL database, and a second copy runs on the author's workstation, where changes are installed first. It has not yet carried many users at once, and the section "Review notes" lists what stands between this code and a large-scale deployment.

Every command below was run on the author's machine during development, but the sequence as a whole has not yet been rehearsed on a second, clean machine. Treat a failure on a fresh install as a defect in this guide and report it.

## What Stilus LMS is

Stilus LMS turns OpenStax textbooks into self-paced courses: it reads a book's source repository, converts each section to a web lesson, and adds exams, practice questions and progress tracking around it.

| Area | What it does |
| --- | --- |
| Course Library | One card per course assigned to the signed-in person, with progress, a search box and subject filters. 48 OpenStax books are registered. |
| Lessons | Book sections converted from CNXML to HTML, split into pages, with formulas (MathML), figures, tables, worked solutions and cross-links between lessons. |
| Reading tools | Text size, focus mode, bookmarks, arrow-key paging, a reading-progress bar and an "On this page" outline. |
| Highlights and notes | Select text to highlight and annotate; one free-standing note per page; a Student Notes page; Markdown export. |
| Chapter review | One page per chapter of every course, gathering each lesson's summary, key equations and key terms. Text selected there is highlighted and saved to Student Notes. |
| Study panel | Beside each lesson: progress, a quick-check question, notes for the page, and the book's key terms. |
| Exams and practice | Multiple-choice chapter exams graded on the server, and practice sets on lessons with instant feedback. Every exam attempt is stored. Questions may contain code blocks. |
| Exam Builder | A teacher writes a chapter exam beside the lesson text, each question linked to its lesson; a second teacher verifies every question; the exam is then published to its chapter. |
| Course roadmap | A Roadmap tab on each course: a critical path network diagram of its chapters and exams, with study-hour estimates, float and the learner's position. |
| Bible courses and lesson plans | The King James Bible as 53 courses in 313 study units, each chapter a lesson. Every one of the sixty-six books also has study material and a leader's plan for every unit. |
| Lesson references | A reference page for every lesson: the sources the book cites, its further-reading list, the outside links in its text, how to cite the lesson, and references added by teachers. |
| Reports and pass marks | For the Admin and Teachers: a roster of each course's Students with progress, exam results and a needs-attention flag, a CSV download, a per-student page, and an analysis of how each exam question was answered. Each course has a pass mark. |
| Syllabus | Each classroom has a syllabus in the layout universities use: course and instructor, description, learning outcomes, materials, graded work with weights, grading scale, a week-by-week schedule, policies and the university's statements. The teacher writes the prose; dates, weights and the schedule come from the classroom. |
| Announcements | A classroom's teacher posts notices for everyone in it, and can pin, edit and delete them. Students read them on their own Announcements page and see a count of new ones on the course page. |
| Forum | Each classroom has a forum where its students and teacher start threads and reply. Every thread is tagged with a chapter. The teacher moderates: delete any post, pin or lock a thread. |
| Assignments | In a classroom, a teacher sets written work from a lesson for all or some students, with an opens and a due time. Students type their answer on the site; the teacher grades it as a percent with feedback, and the grade counts in the classroom gradebook. |
| Staff menu | Teachers and the Admin get a second bar with three parents: Teaching, Campus and Administration. Each lists its pages and has a page of its own. |
| Course Metrics | Per-course progress, practice results and a recency-weighted exam score. |
| Search | Ctrl+K searches course titles, lesson titles and lesson text within the person's assigned courses. |
| Accounts and roles | Three roles: Admin, Teacher and Student. The Admin and Teachers create accounts and assign courses. There is no public registration, and every course page requires signing in. |
| Entitlements | A table of what each role may Create, Read, Update, Delete and Assign, editable by the Admin. |
| Themes | Seven selectable themes, light and dark. |
| License | A License tab showing the AGPL 3.0 notice and full text. |

Exam and practice questions come from three places: files written by hand, the multiple-choice review questions inside the books, and the OpenStax Exercises question bank. The hand-written files were drafted with AI assistance; the other two sources are OpenStax's own questions, used unchanged apart from conversion to plain text.

### Themes

The platform has seven themes, chosen from the row of colour swatches in the top bar and remembered per browser. Each screenshot shows the Course Library at 1440 by 900 pixels, taken from the author's development copy with sample progress data.

**Clean** — light, indigo accent.

![Course Library in the Clean theme](images/theme-clean.png)

**Mint** — light, green accent.

![Course Library in the Mint theme](images/theme-mint.png)

**Vibrant** — colour gradients.

![Course Library in the Vibrant theme](images/theme-vibrant.png)

**Dark** — navy, technical.

![Course Library in the Dark theme](images/theme-dark.png)

**Crimson** — dark with a red accent.

![Course Library in the Crimson theme](images/theme-crimson.png)

**Editorial** — light, serif, academic.

![Course Library in the Editorial theme](images/theme-editorial.png)

**Azure** — editorial layout with a light blue accent.

![Course Library in the Azure theme](images/theme-azure.png)

## Architecture and requirements

The platform is one Next.js application and one PostgreSQL database on a single Linux machine; course text is imported once from local clones of the OpenStax book repositories and then served from the database.

| Component | Version used | Role |
| --- | --- | --- |
| Linux | Zorin OS (Ubuntu-based) | Host. Any recent Ubuntu or Debian should behave the same. |
| Node.js | Current LTS, installed with nvm | Runs the web application and the import scripts. |
| Next.js | 16.4.6 (App Router, TypeScript) | Web application: pages, server actions, search and export routes. |
| React | 19.3.0 | User interface. |
| Tailwind CSS | 4 | Styling and the seven themes. |
| Prisma | 7.10.1, with `@prisma/adapter-pg` | Database schema, migrations and queries. |
| PostgreSQL | 17, official Docker image | All course text, questions, learners and progress. |
| Docker + Compose | From the distribution's packages | Runs PostgreSQL only. |
| Python | 3, standard library only | The two question-harvesting scripts. |
| git | Any recent version | Fetches the code and the book repositories. |

### Layout on disk

The paths below are the ones the code expects. Two of them are fixed in the code today: the content folder (`CONTENT_DIR` in `app/lib/books.ts`) and the database volume (in `docker-compose.yml`). Change both if you install elsewhere.

| Path | Holds |
| --- | --- |
| `/data/openstax-lms/docker-compose.yml` | The PostgreSQL service definition. |
| `/data/openstax-lms/pgdata/` | PostgreSQL's data files. Owned by the database; do not change its permissions. |
| `/data/openstax-lms/app/` | The application: `app/` (pages), `lib/`, `scripts/` (importers), `prisma/` (schema and migrations), `public/`. |
| `/data/openstax-lms/content/<repo>/` | One clone per OpenStax book repository. |
| `/data/openstax-lms/content/exams/<book>/` | Chapter exam files, one Markdown file per chapter. |
| `/data/openstax-lms/content/exercises/<book>/` | Lesson practice-set files, one per lesson. |
| `/data/openstax-lms/content/bank-cache/` | Questions downloaded from OpenStax Exercises, kept so re-runs do not download again. |

### Capacity

The 39 book repositories behind the 48 registered books take about 15 GB on disk. The full import produces roughly 935 chapters and 6,270 lessons. Allow 30 GB of free disk and 8 GB of memory.

## What ships with this guide

Only the application's source repository needs to accompany this guide; every software package is downloaded during installation from its public source, so the machine needs internet access.

| Item | Sent with the guide? | Where it comes from |
| --- | --- | --- |
| Application source: `app/`, `lib/`, `scripts/`, `public/`, `prisma/` (schema and migrations) | Yes, in the repository | The author |
| `package.json` and `package-lock.json` | Yes, in the repository | They name every Node package and its exact version. |
| Configuration: `tsconfig.json`, `postcss.config.mjs`, `prisma7.config.ts` | Yes, in the repository | The author |
| `LICENSE` (AGPL 3.0) | Yes, in the repository | The same text OpenStax ships in `rex-web` and `tutor-js`. |
| Hand-written files for Astronomy 2e: the Chapter 1 exam and one lesson practice set | In the repository's `authored/` folder | Written on the author's machine; see step 8 of the install. |
| `docker-compose.yml` | Not in the repository | Reproduced in full in "Install the platform". |
| Node packages (`node_modules/`) | No | `npm install` downloads them from the npm registry. |
| Generated database client (`generated/`) and build cache (`.next/`) | No | Created by `npx prisma generate` and by starting the site. |
| `.env` | No, never | It holds the database password. Each install writes its own. |
| Database files (`pgdata/`) | No | Each install starts with an empty database: no accounts, courses, progress or teacher-built exams. |
| OpenStax book repositories (about 15 GB) | No | Cloned from github.com/openstax. |
| Question-bank downloads (`content/bank-cache/`) | No | Fetched from exercises.openstax.org by the fetcher. |

### Packages installed along the way

| Kind | Packages | Installed by |
| --- | --- | --- |
| System | `docker.io`, `docker-compose-v2`, `git`, `python3`, `curl` | `apt`, step 1 |
| Runtime | nvm 0.40.3 and Node.js LTS | Step 2 |
| Database | The `postgres:17` Docker image | `docker compose up -d`, step 4 |
| Node, application | `next` 16.4.6, `react` 19.3.0, `react-dom` 19.3.0, `@prisma/client` 7.10.1, `@prisma/adapter-pg` 7.10.1, `dotenv`, `fast-xml-parser` 5 | `npm install`, step 6 |
| Node, build tools | `prisma` 7.10.1, `typescript` 5, `tsx` 4, `tailwindcss` 4, `@tailwindcss/postcss` 4, and the `@types` packages for Node and React | `npm install`, step 6 |
| Python | None beyond the standard library | Nothing to install |
| Fonts | The site's typefaces, fetched from Google Fonts by Next.js when the site first starts | Automatic |

The Node package list above was taken from a development snapshot; `package.json` in the repository is the authority.

## Install the platform

Nine steps bring up an empty site with one Admin account and no courses; allow about 20 minutes. The code is at [github.com/ndelvalle01/stilus-lms](https://github.com/ndelvalle01/stilus-lms), on the `master` branch. The repository is private at the time of writing, so ask the author for access first. Replace `<password>` with a database password of your choosing.

1. **Install the system packages.**

   ```bash
   sudo apt update
   sudo apt install -y docker.io docker-compose-v2 git python3 curl
   sudo usermod -aG docker $USER
   ```

   Log out and back in so the `docker` group takes effect.
2. **Install Node.js with nvm.**

   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
   source ~/.bashrc
   nvm install --lts
   ```
3. **Create the folders and fetch the code.**

   ```bash
   sudo mkdir -p /data/openstax-lms
   sudo chown $USER /data/openstax-lms
   mkdir /data/openstax-lms/content
   git clone https://github.com/ndelvalle01/stilus-lms.git /data/openstax-lms/app
   ```
4. **Define and start the database.** Save this as `/data/openstax-lms/docker-compose.yml`. Indent with two spaces, no tabs.

   ```yaml
   services:
     db:
       image: postgres:17
       environment:
         POSTGRES_USER: lms
         POSTGRES_PASSWORD: <password>
         POSTGRES_DB: lms
       ports: ["127.0.0.1:5432:5432"]
       volumes: ["/data/openstax-lms/pgdata:/var/lib/postgresql/data"]
   ```

   ```bash
   cd /data/openstax-lms
   docker compose up -d
   docker compose exec db psql -U lms -c '\l'
   ```

   The last command should list a database named `lms`. The port is bound to `127.0.0.1` so the database is reachable only from this machine.
5. **Tell the application where the database is.** Create `/data/openstax-lms/app/.env` with one line, using the same password:

   ```
   DATABASE_URL="postgresql://lms:<password>@localhost:5432/lms"
   ```
6. **Install packages and build the database tables.**

   ```bash
   cd /data/openstax-lms/app
   npm install
   npx prisma migrate deploy
   npx prisma generate
   npx tsc --noEmit
   npx tsx scripts/check-tenancy.ts
   ```

   `migrate deploy` applies the migrations stored in `prisma/migrations`; they also create the home organization, named Stilus LMS, which every account made in the next step belongs to. `check-tenancy.ts` should report that all 36 tables are placed. `tsc` should print nothing; any output is a type error to report. Ignore any notice offering a newer major version of Prisma or npm.
7. **Create the Admin account.** The site has no public registration, so the first account is made from the terminal. The script asks for a name, an email and a password of at least eight characters. This Admin belongs to the home organization and so runs the whole site (see Organizations).

   ```bash
   npx tsx scripts/create-admin.ts
   ```
8. **Copy in the hand-written exams.**

   ```bash
   [ -d authored ] && cp -r authored/* /data/openstax-lms/content/
   ```

   They are loaded later, with each course's other exams.
9. **Start the site.**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` and sign in as the Admin. The Course Library is empty until courses are loaded. The Admin sees every course; every other account sees only the courses assigned to it.

`npm run dev` is the development mode, used while changing the code. To run the site for other people, use the production build described in "Run the production build".

## Load course content

A course is loaded by cloning its OpenStax repository and running three import scripts with the book's name; start with one book to prove the pipeline, then load the rest.

### One course first

```bash
cd /data/openstax-lms/content
git clone --depth 1 https://github.com/openstax/osbooks-astronomy.git

cd /data/openstax-lms/app
npx tsx scripts/import-toc.ts astronomy-2e
npx tsx scripts/import-content.ts astronomy-2e
npx tsx scripts/import-summaries.ts astronomy-2e
```

| Script | What it does |
| --- | --- |
| `import-toc.ts` | Reads the book's collection file and creates the course, its chapters and its lessons. Units are flattened into chapters. |
| `import-content.ts` | Converts each lesson from CNXML to HTML, rewrites cross-links, and stores the text and its search index. It ends with a count of lessons and pages and reports any CNXML tag it did not recognise. |
| `import-summaries.ts` | Builds the summary shown beside each lesson from its learning objectives. |

For Astronomy 2e expect 30 chapters and 185 lessons. Reload the Course Library and open a lesson to check text, figures and formulas.

The clones must stay on disk after import: lesson images are served straight from each repository's `media` folder.

### All registered courses

Clone the 39 repositories (about 15 GB):

```bash
cd /data/openstax-lms/content
for r in osbooks-american-government osbooks-anatomy-physiology osbooks-astronomy \
  osbooks-biology-bundle osbooks-business-ethics osbooks-business-law osbooks-calculus-bundle \
  osbooks-chemistry-bundle osbooks-college-algebra-bundle osbooks-college-physics-bundle \
  osbooks-entrepreneurship osbooks-foundations-information-systems \
  osbooks-introduction-anthropology osbooks-introduction-business \
  osbooks-introduction-intellectual-property osbooks-introduction-philosophy \
  osbooks-introduction-political-science osbooks-introduction-python-programming \
  osbooks-introduction-sociology osbooks-introductory-statistics-bundle \
  osbooks-life-liberty-and-pursuit-happiness osbooks-lifespan-development osbooks-microbiology \
  osbooks-neuroscience osbooks-nursing-external-bundle osbooks-organic-chemistry osbooks-physics \
  osbooks-prealgebra-bundle osbooks-principles-accounting-bundle osbooks-principles-data-science \
  osbooks-principles-economics-bundle osbooks-principles-finance osbooks-principles-marketing \
  osbooks-principles-of-management osbooks-psychology osbooks-university-physics-bundle \
  osbooks-us-history osbooks-workplace-software-skills osbooks-world-history; do
  [ -d "$r" ] || git clone --depth 1 "https://github.com/openstax/$r.git" || break
done
```

Then import every course. The loop stops at the first error.

```bash
cd /data/openstax-lms/app
for b in astronomy-2e biology-2e microbiology anatomy-and-physiology-2e chemistry-2e organic-chemistry \
  calculus-volume-1 prealgebra-2e college-algebra-2e precalculus-2e introductory-statistics-2e \
  principles-economics-3e university-physics-volume-1 university-physics-volume-2 \
  university-physics-volume-3 college-physics-2e physics introduction-business-2e business-ethics \
  business-law-i-essentials-2e principles-management organizational-behavior entrepreneurship \
  principles-marketing principles-finance-2e principles-financial-accounting \
  principles-managerial-accounting introduction-intellectual-property \
  foundations-information-systems workplace-software-skills introduction-philosophy-2e \
  introduction-python-programming principles-data-science us-history world-history-volume-1 \
  world-history-volume-2 life-liberty-and-pursuit-happiness psychology-2e \
  introduction-sociology-3e american-government-4e introduction-political-science \
  introduction-anthropology lifespan-development introduction-behavioral-neuroscience \
  nutrition pharmacology population-health; do
  npx tsx scripts/import-toc.ts $b && npx tsx scripts/import-content.ts $b && \
  npx tsx scripts/import-summaries.ts $b || break
done
```

This loads 47 courses. The 48th registered book, `college-physics-ap-courses-2e`, is left out because it largely repeats College Physics 2e; add it to the loop if wanted.

Running any import script with no book name prints the list of registered books. To register another OpenStax book, add an entry to `app/lib/books.ts` naming its repository, collection file, subject and a one-line description.

## Build exams and practice sets

Exams and practice sets are Markdown files that one loader, `import-assessments.ts`, reads into the database; two scripts generate those files from OpenStax's own questions, and files can also be written by hand.

| Source | Script | Applies to |
| --- | --- | --- |
| Review questions inside the book | `scripts/harvest-questions.py` | Books whose source files hold multiple-choice questions with an answer letter. |
| OpenStax Exercises question bank | `scripts/fetch-bank-questions.py` | Books whose lessons only refer to questions held at exercises.openstax.org. |
| Hand-written files | none | Any book. Astronomy 2e has one hand-written chapter exam and one hand-written practice set. |

### Rules both generators follow

- Only multiple-choice questions with 3 to 6 choices and exactly one identifiable correct answer are used.
- Questions containing a formula, picture or table, or referring to a figure, are left out. Code blocks are kept.
- Each lesson keeps questions for practice first: two if it has five or more usable questions, one if it has two to four.
- The chapter exam then takes up to 20 of the rest, spread across the chapter's lessons. An exam needs at least five questions; held-back questions are returned to reach that.
- Whatever the exam does not take joins the lesson's practice set, up to six questions.
- Generated exams have no time limit. A file written by hand is never overwritten.
- Each script prints, per book, how many questions it left out and why.

### Books with questions in their source files

```bash
cd /data/openstax-lms/app
for b in biology-2e anatomy-and-physiology-2e microbiology psychology-2e \
  introduction-sociology-3e us-history american-government-4e \
  principles-financial-accounting principles-managerial-accounting \
  college-physics-2e introductory-statistics-2e business-law-i-essentials-2e; do
  python3 scripts/harvest-questions.py $b && npx tsx scripts/import-assessments.ts $b || break
done
```

Results from the author's test run of the generator:

| Course | Chapters | Chapter exams | Lesson practice sets |
| --- | --- | --- | --- |
| Biology 2e | 47 | 47 | 205 |
| Anatomy and Physiology 2e | 28 | 28 | 166 |
| Microbiology | 26 | 26 | 120 |
| U.S. History | 32 | 32 | 112 |
| Psychology 2e | 16 | 16 | 86 |
| Introduction to Sociology 3e | 21 | 21 | 74 |
| College Physics 2e | 34 | 13 | 64 |
| Principles of Financial Accounting | 16 | 16 | 54 |
| Principles of Managerial Accounting | 13 | 13 | 44 |
| Business Law I Essentials 2e | 14 | 1 | 27 |
| American Government 4e | 17 | 15 | 25 |
| Introductory Statistics 2e | 13 | 2 | 15 |

That is 230 chapter exams and 992 practice sets from 3,545 questions. Counts can differ slightly if a book repository has been revised since.

### Books with questions in the question bank

```bash
cd /data/openstax-lms/app
for b in nutrition pharmacology population-health principles-marketing principles-finance-2e \
  business-ethics introduction-intellectual-property foundations-information-systems \
  workplace-software-skills introduction-python-programming principles-data-science \
  introduction-philosophy-2e introduction-political-science introduction-anthropology \
  lifespan-development introduction-behavioral-neuroscience organic-chemistry physics \
  world-history-volume-1 world-history-volume-2 life-liberty-and-pursuit-happiness; do
  python3 scripts/fetch-bank-questions.py $b && npx tsx scripts/import-assessments.ts $b || break
done
```

The fetcher uses only questions the book's lessons refer to. It asks the bank for the book in pages of 100, falls back to one question every half second for anything missed, and waits when the bank reports it is busy. A stopped run resumes from `content/bank-cache/` when the command is repeated.

The bank publishes the correct answer for some books and withholds it for others; a question without a published answer cannot be scored and is left out. Chapter exams produced on the author's machine:

| Course | Chapters | Chapter exams | Main reason questions were left out |
| --- | --- | --- | --- |
| Pharmacology | 40 | 40 | None left out |
| Population Health | 35 | 35 | None left out |
| Nutrition | 20 | 20 | None left out |
| Principles of Marketing | 19 | 19 | Not multiple choice |
| Introduction to Behavioral Neuroscience | 19 | 19 | Answer not published |
| Lifespan Development | 17 | 17 | Not multiple choice |
| Introduction to Python Programming | 15 | 15 | Not multiple choice |
| Foundations of Information Systems | 12 | 12 | Not multiple choice |
| Business Ethics | 11 | 8 | Not multiple choice |
| Introduction to Intellectual Property | 5 | 5 | Not multiple choice |
| Principles of Data Science | 10 | 2 | Not multiple choice |
| Principles of Finance 2e | 20 | 0 | Not multiple choice, or answer not published |
| Workplace Software Skills | 15 | 0 | Not multiple choice, or answer not published |
| Introduction to Political Science | 16 | 0 | Answer not published |
| Introduction to Philosophy 2e | 12 | 0 | Not multiple choice |
| Introduction to Anthropology | 20 | 0 | Not multiple choice |
| Organic Chemistry | 31 | 0 | Not multiple choice |

Four more courses produced no exams. Physics (high school, 23 chapters): the answer is not published for 810 of its 847 questions. World History Volume 1 (17 chapters) and Volume 2 (15 chapters): about half the questions are not multiple choice and the answer is not published for the rest. Life, Liberty, and the Pursuit of Happiness (16 chapters): no answers are published. In total the bank supplied 192 chapter exams across 11 of the 21 courses.

### Courses with no generated exams

These books offer only open-ended problems or formula-based questions, so their exams must be written: Astronomy 2e (Chapter 1 is written), Calculus Volume 1, Chemistry 2e, Prealgebra 2e, College Algebra 2e, Precalculus 2e, University Physics Volumes 1 to 3, Principles of Economics 3e, Introduction to Business 2e, Principles of Management, Organizational Behavior and Entrepreneurship.

### Writing an exam by hand

Save chapter exams as `content/exams/<book>/chapter-NN.md` and lesson practice sets as `content/exercises/<book>/<module-id>.md`, then run `import-assessments.ts` for the book.

```markdown
# Chapter 1 exam: Science and the Universe
Time: 20

Q: Which unit do astronomers use for distances between stars?
- Kilometre
* Light-year
- Astronomical unit
- Parsec per second
Why: A light-year is the distance light travels in one year.
```

`*` marks the correct choice, `-` the others, `Why:` the explanation shown after answering, and the optional `Time:` line sets a limit in minutes. Exams take 3 to 6 choices and practice sets 2 to 4. A code block goes between two lines of three backticks after the `Q:`, a choice or the `Why:` line.

## Accounts, course access and the Exam Builder

After courses are loaded, the Admin creates the other accounts and assigns each one its courses; nobody but the Admin sees a course until it is assigned.

### The staff menu

Teachers and the Admin see a second bar under the main navigation. Its pages are grouped under three parents:

| Parent | Pages beneath it | Address of the parent page |
| --- | --- | --- |
| **Teaching** | Exam Builder, Reports | `/teaching` |
| **Campus** | Universities, Colleges, Departments, Classrooms | `/campus` |
| **Administration** | Accounts, Entitlements and, for the platform's Admin only, Organizations and licences | `/admin` |

Pointing at a parent, or reaching it with the Tab key, lists its pages; clicking it opens a page with a card for each, showing a short figure such as how many classrooms are open. Each person sees only the pages their role and position allow. A parent with a single page for that person is replaced by a direct link to the page, so a Teacher with default entitlements sees Teaching, Campus (or Classrooms alone) and Accounts. Students have no staff bar.

### Roles and entitlements

The Admin manages these on the **Entitlements** page, under Administration. Each role has a row per resource with five switches: Create, Read, Update, Delete and Assign. The defaults are below; the Admin row is fixed.

| Role | Exams and questions | Accounts and course access | Reports | Classrooms | Departments | Colleges | Universities | Entitlements table |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Admin | All five | All five | All five | All five | All five | All five | All five | All five |
| President, Dean, Department Chair | Same as Teacher | Same as Teacher | Same as Teacher | Same as Teacher | None | None | None | None |
| Teacher | All five | Create, Read, Update, Assign | Read, Update | All five | None | None | None | None |
| Student | None | None | None | None | None | None | None | None |

- **Creating accounts.** The Admin or a Teacher enters a name, email, starting password and role, and ticks the courses to assign. The site sends no email, so the creator passes the sign-in details on. The starting password is temporary: the person must choose their own at first sign-in.
- **Leadership roles.** Department Chair, Dean and President are roles of their own, shown as a coloured label beside the person's menus. Only the Admin gives or removes them, on the account's page under Accounts; a Teacher creating or editing an account is offered Teacher and Student only, and a request for any other role is refused. Each starts with a Teacher's entitlements, so the person can still teach, and has its own rows in the entitlements table. The role by itself shows nothing extra: it makes the account eligible to be named chair of a department, dean of a college or president of a university, and what the person then sees comes from that post. When the Admin changes such an account to another role, it leaves the posts that role held.
- **Who manages whom.** The Admin manages every account but his own. A Teacher manages only the accounts they created, and no longer manages one the Admin has made a Department Chair, Dean or President.
- **Which courses.** The Admin can assign any course. A Teacher can assign only courses assigned to them.
- **One Admin.** In each organization (see Organizations below). The role is set from the terminal with `create-admin.ts` on a new install, or handed over with `make-admin.ts <email> --replace`. It cannot be granted on the web page.

### Exam Builder

A teacher's exam moves through four states, and learners see it only in the last.

1. **Draft.** The author picks a chapter, reads a lesson in the left pane and writes questions in the right. Each question has 3 to 6 choices with one correct, and is linked to the lesson shown. Practice questions the lesson already has can be copied in.
2. **In review.** Submitting needs at least three sound questions. A teacher other than the author verifies each question against its lesson, then marks the exam verified or returns it with a note. The Admin may verify any exam, including his own.
3. **Verified.** Anyone with the Assign entitlement publishes it to its chapter.
4. **Published.** The exam appears on its chapter beside any imported exam. It can later be retired, which hides it and keeps past attempts.

Editing a question clears its verification. Teachers work only on exams in their assigned courses, and the importer never overwrites a teacher's exam.

### Course roadmap

Each course page has a **Roadmap** tab drawing the course as an activity-on-node network. Chapters are read in book order and each exam follows its chapter, so reading forms the critical path and an exam taken late has float. Hours are estimates: reading at 200 words a minute from the length of each chapter, and an exam's time limit or 1.5 minutes per question. An exam counts as done once the learner's best score reaches the course's pass mark; a lower score shows the exam as started.

### Chapter review

Every chapter of every course has a review page at `/courses/<course>/review/<chapter number>`. It is reached from **Chapter review →** on each chapter card of the course page, and from the banner and the chapter list of any lesson. Nothing is imported for it: the page is cut from the lesson text already stored.

- **What it shows.** One block per lesson with the book's section summary or key concepts, its key equations where the book has them, and its key terms. A lesson the book gives no summary for shows the lesson's stored summary instead, under **At a glance** and **Learning objectives**.
- **Highlighting.** Selecting text offers **Highlight** and **Highlight + note**, as in a lesson. The highlight is kept with the lesson it came from and appears on **Student Notes** marked **Chapter review**, with a link back to that lesson's block. It is also in the Markdown export.
- **Links onward.** Each block opens its lesson and, where one exists, its practice set; the side panel lists the chapter's exams.
- **Access.** The same rule as the course: a person who cannot open the course gets a not-found page.

Review highlights are stored in the existing highlights table under page 0, so no migration is needed. A lesson's own highlights are not shown on the review, and the reverse.

### Bible courses and lesson plans

Besides OpenStax textbooks, Stilus holds the King James Bible as courses, for churches that want to carry their Bible study online. All sixty-six books are there as text. Every book also has study material and lesson plans, held in a study file of its own.

**How it is laid out.** The Bible is 53 courses divided into 313 study units, set out in `kjv/outline.json`.

| Level | What it is | Example |
| --- | --- | --- |
| Course | One book, named for it and filed under **Bible** in the Course Library | *Genesis (KJV)* |
| Unit | A run of a few chapters that a group covers in one session; one lesson plan goes with it | Unit 3: Noah and the flood (Genesis 6–9) |
| Lesson | One chapter of the Bible, named by its opening words | Genesis 8 · And God remembered Noah |

- A Bible course says **Unit** wherever a textbook says Chapter, since the books already have chapters of their own. The staff pages for reports, pacing, the gradebook and the Exam Builder still say Chapter and mean the unit.
- Two courses hold several short books: **The Minor Prophets**, Hosea to Malachi, and **2 John, 3 John and Jude**. The other fifty-one are one book each.
- Psalms follows its five traditional books in sets of about ten psalms; Psalm 119 and the songs of degrees are units of their own.
- A long chapter read as plain text is turned in pages of about thirty verses.
- In the Course Library the Bible courses come after the textbooks, in the order the books stand in the Bible.

**Books with study material.** Where a study file has been written, each chapter is read passage by passage, and each passage is a lesson holding:

- the verses, numbered, exactly as in the King James text;
- a short **Summary** of the passage;
- two questions **For reflection**;
- **Key Terms**, mostly King James words whose meaning has shifted, such as *conversation* or *corn*.

The letters are studied this way, passage by passage. The longer books of narrative, history, poetry and prophecy are studied a chapter at a time: the whole chapter is one lesson with one summary, one pair of questions and one list of key terms. A study file says which by how it divides each chapter. A book without a study file has none of these, and its unit review says there is nothing to review yet.

Everything else works as for any course: highlighting into Student Notes, the unit review, classrooms, the syllabus, announcements, the forum, assignments, and exams written in the Exam Builder. No exam questions are supplied.

**Lesson plans.** A course with study material has a leader's plan for each of its units, at **Lesson plans for leaders** on the course page. A plan gives the main point, aims, a timed shape for an hour, background for the leader, an opening question, the passages to read, questions to observe, interpret and apply, a key verse, other passages to have ready, a note where churches read the passage differently, a closing, and something for the week ahead. **Print or save as PDF** prints it alone. Plans are shown to Teachers, chairs, deans, presidents and the Admin who have the course; a Student is never shown them or told they exist.

**The stance of the material.** The plans are text-centred and written for no one denomination: they ask what the passage says, what it means and what to do with it, and where traditions differ they say so without settling it. The unit divisions and titles follow widely used outlines of each book. All of it was drafted for this project and has not been reviewed by a minister; a church should read it against its own teaching before using it.

**Bringing it in, and changing it.** The text is in `kjv/text/<Book>.json`, the units in `kjv/outline.json` and the study material in `kjv/study/<book>.json`, all in the repository.

```bash
npx tsx scripts/import-kjv.ts
```

The script checks that every chapter is in exactly one unit and every verse of a studied chapter in exactly one passage. It is safe to run again after editing the outline or a study file. A lesson is known by the chapter or passage it holds, so when units are redrawn the lessons move to their new place and students keep their progress, highlights and notes; exams and forum threads follow their chapter into its new unit. When a chapter first gains study material, marks made on the undivided chapter stay with its first passage. A course that is no longer in the outline is removed once it is empty; if it still has a classroom it is left in place and the script says so.

Then assign the courses to accounts under Accounts, as with any other course. The course list there has **Tick all**, **Tick all Bible books** and **Clear all** buttons.

**The Bible in the campus structure.** A second script sets the Bible courses out under Campus and opens a classroom for each:

```bash
npx tsx scripts/setup-kjv-campus.ts
```

| University | College | Department | Courses |
| --- | --- | --- | ---: |
| Bible Institute | Old Testament | The Law | 5 |
| | | Old Testament History | 12 |
| | | Wisdom and Poetry | 5 |
| | | Major Prophets | 5 |
| | | Minor Prophets | 1 |
| | New Testament | Gospels and Acts | 5 |
| | | Paul's Letters | 13 |
| | | General Letters and Revelation | 7 |

- **Classrooms.** Each course gets one open classroom, named for the book, such as *Genesis study*, with an ID such as `GENE-2612-01`. The Admin is its teacher. It starts on the day the script is run and lasts one week for each unit of the course, so Genesis runs fourteen weeks. It has no students. Change the name, dates, teacher's students and ID on the classroom's page.
- **Safe to run again.** It makes only what is missing. A university, college or department that already exists by name is used as it is; a course someone has placed in a department by hand stays there; a course that already has a classroom is not given another. The one department courses are moved out of is *Bible Department*, which the Departments page makes from the Course Library's subject; it is removed once empty.
- **Afterwards.** Everything it makes is ordinary and can be renamed, moved or deleted on the site. Name a chair, deans and a president on the department, college and university pages. The syllabus of each classroom shows *Bible Institute · Old Testament · The Law* above the course title, and carries any syllabus statements written on the university's page.

**Credit.** The King James Version is in the public domain in the United States; in the United Kingdom its printing is governed by Crown letters patent. Bible courses are credited as "Text of the Holy Bible, King James Version. Public domain." in place of the OpenStax credit, which each course takes from its `publisher`. The `bible_courses` migration adds that column and the `LessonPlan` table.

### Lesson references

Every lesson has a reference page at `/lessons/<lesson id>/references`, reached from **References** in the lesson's banner and from **References →** on each block of the chapter review. Anyone who can open the course can read it.

- **Added by your teachers.** One shared list per lesson. Each entry has a kind (Book, Article, Website, Video or Other), a title, and optionally an author, publication details, a link and a note on why it is worth reading. A link is kept only when it starts with `http://` or `https://`.
- **Sources cited in this lesson.** The citations the book attaches to its text, numbered, with bare web addresses turned into links. American Government 4e is a good test.
- **Further exploration, from the book.** The book's own reading list for the lesson, where it has one. Astronomy 2e has them on the last lesson of most chapters.
- **Web links in this lesson.** Every outside link in the lesson's text, once each.
- **Cite this lesson.** A ready-made citation naming OpenStax, the lesson, the chapter and the book, with the book's license.

The three book sections are cut from the lesson text already stored, so nothing is imported again; a lesson the book gives none of them says so. Who may add, edit and remove references is set by the **Lesson references** row of the entitlements table: Teachers may by default, in courses assigned to them, and Students may not. The chapter list beside the page shows how many references each lesson has had added.

Added references are stored in the `LessonReference` table, created by the `references` migration.

### Reports and pass marks

**Reports**, under Teaching in the staff bar, is open to anyone whose role has Read on the Reports resource. The Admin reports on every course; a Teacher only on courses assigned to them. Students cannot open any report.

- **Course roster.** One row per Student assigned to the course: lessons completed, chapters read, practice sets, exams passed, the recency-weighted exam score, study hours left on the roadmap and the date last active. Staff accounts are left out.
- **Needs attention.** A Student is flagged as not started, as inactive for 14 days or more, or as having an exam waiting when a chapter is fully read and its exam is not yet passed.
- **CSV download.** The roster downloads as a `.csv` file for a spreadsheet.
- **Student page.** The same figures for each course the viewer reports on, with every exam attempt, its date and whether the exam is passed.
- **Exam analysis.** For each question, how many Students picked each choice. A question with five or more answers is marked for checking when most Students chose a different answer from the keyed one, or fewer than 30% answered correctly.
- **Pass mark.** Each course has a pass mark, 70% by default, set on its roster page by anyone with Update on Reports. An exam is passed when the best score reaches it. Reports and the roadmap use the same mark. A course has one mark for every organization, so only the home organization changes it.

Reports are worked out from records the platform already keeps; nothing new is collected. The only new stored value is the pass mark, added by the `reports` migration.

### Classrooms

**Classrooms**, under Campus in the staff bar, is open to anyone whose role has Read on the Classrooms resource. A classroom is one run of one course: a teacher, a roster of Students, a start date and an end date. The Admin sees every classroom; a Teacher sees the ones they created.

- **Creating one.** The teacher names the classroom, picks one of their courses and enters a start date, then either an end date or a duration in weeks, from which the end date is worked out. The duration shown is counted from the two dates.
- **Registering students.** The teacher ticks existing Student accounts or creates a new Student on the classroom page. The Admin can register any Student; a Teacher the Students they created and the ones who already have the course. Registering also assigns the course to a Student who does not have it. Removing a Student from an open classroom withdraws course access only if the classroom is what gave it.
- **Gradebook.** Each classroom page links to a Gradebook: one row per student, one column per published exam of the course, and a grade. A student's score on an exam is their recency-weighted score across attempts. The grade is the average of those scores, counted by each exam's weight. Exams count equally until the teacher sets weights on the Gradebook page; only the proportions matter, and a weight of 0 leaves an exam out. While the classroom is open, an exam a student has not taken is left out of their grade so far, and the "If closed today" column shows the grade with those exams counted as zero. **Download as CSV** exports the gradebook.
- **Figures while open.** Class size, each student's grade so far and the class average (the mean of those grades) are worked out live. Students with no exam attempts have no grade yet and are left out of the class average.
- **Closing.** Closing saves the final class size, each student's end of course average (their gradebook grade, with every exam not taken counted as zero) and the end of class average. Saved figures do not change afterwards. The classroom's Students keep the lessons and their past attempts but can no longer start an exam in that course, unless they are also in another open classroom for it. An attempt already under way can still be handed in. Students who have the course without a classroom are not affected.
- **Roster import.** On the classroom page a teacher can register a whole class from a CSV file, or pasted text, with one student per line: a name and an email address. A first line naming the columns is optional. Students without an account get one with a random 12-character starting password. The passwords are shown once, can be downloaded as a CSV file, and are not stored; each student chooses their own at first sign-in. Lines that cannot be used are listed with the reason. One import holds at most 500 students.
- **Pacing.** The Pacing page spreads the course's study hours (the roadmap's estimates) evenly over the classroom's dates, which gives each chapter a finish-by date and a target chapter for today. A student is behind schedule when their progress trails the class time elapsed by more than 10 points. The page flags students who are behind schedule, below the pass mark, not started, inactive for 14 days, or have exams waiting. Nothing is flagged before the start date.
- **Grades and charts.** For the teacher: how grades are spread, the class average on each exam, each student's grade against the pass mark, and each student's progress against the schedule.
- **Question analysis.** For each exam the classroom has taken, the five questions its students most often got wrong and the wrong answer they chose most. The course-wide analysis of every question stays on the Reports pages.
- **My grades.** A student opens My grades from the classroom line on their course page: their grade, their score on each exam beside the class average, and their pace. The class average for an exam appears only once three classmates have taken it, and no other student's results are shown.
- **Reopening and deleting.** Only the Admin can reopen a closed classroom, which discards its saved results. An open classroom can be deleted; a closed one is a record and cannot.
- **Reports.** Closed classrooms are listed on the Reports page with their saved figures.
- **What the student sees.** The course page shows the student's classroom for that course: its name, teacher, dates, how many days are left, today's target chapter and whether they are on schedule, or once it is closed, the closing date and their end of course average.

The end date does not close a classroom by itself; the list marks a classroom that is past its end date so the teacher can close it. The `classrooms` migration adds two tables, `Classroom` and `ClassroomStudent`; the `gradebook` migration adds `ClassroomExamWeight`. Dates and "today" on these pages are in UTC.

**Classroom IDs.** Every classroom has a short ID that tells it apart from other classrooms of the same course, such as `ASTR-2701-02`: four letters from the course, the year and month it starts, and a section number. Leave the ID box blank when creating a classroom and the next free one is given; a teacher may type their own instead (letters, digits, hyphens and full stops, up to 20 characters). No two classrooms can share an ID, and it can be changed under **Name, ID and dates** while the classroom is open. The ID appears in the classrooms list, on every classroom page, on the syllabus, in the gradebook CSV, on the department page, and for students on the course page, My grades and My assignments. The `classroom_ids` migration adds the column; `npx tsx scripts/assign-classroom-ids.ts` gives an ID to any classroom that has none and is safe to run again.

### Syllabus

Each classroom has a **Syllabus** page, beside Roster in the classroom's tabs. Its sections follow the components university syllabus policies commonly require.

| Section | Where it comes from |
| --- | --- |
| Course information | The classroom's name and dates, and the course's estimated study hours. |
| Instructor | The teacher's name; contact details and office hours are typed. |
| Course description | Typed. A starting paragraph is offered. |
| Learning outcomes | Typed, one per line. The starting list is the book's first learning objective for each chapter, up to twelve. |
| Required materials | The course's OpenStax book, its link and license; other materials are typed. |
| Graded work | Every published chapter exam and every assignment that counts, with its share of the final grade from the Gradebook's weights. |
| Grading scale | Typed. A standard A to F scale and the course's pass mark are offered. |
| Schedule | One row per week of the classroom. Each chapter sits in the week Pacing says it should be finished, with its exam; each assignment sits in the week it is due. |
| Course policies | Typed. |
| University statements | Written once on the university's page, under **Syllabus statements**, and shown on every syllabus of that university's courses. A course not placed in a university has none. |
| Changes to this syllabus | A fixed notice. |

- **Writing and publishing.** Only the classroom's teacher and the Admin see the form. **Save without publishing** keeps a draft; **Save and publish to students** makes it visible; a published syllabus can be withdrawn. In typed text, a blank line separates paragraphs and a short line on its own becomes a heading.
- **Always current.** Only the typed parts are stored. Changing the classroom's dates, an exam weight or an assignment changes the syllabus the next time it is opened.
- **Students.** A student opens it from **Syllabus →** on the course page or from My grades, at `/syllabus/<classroom id>`, and only for a classroom they sit in. Until it is published they are told it is not ready.
- **Printing.** **Print or save as PDF** prints the document alone, without the site's menus or the form.

The `syllabus` migration adds the `Syllabus` table and the `syllabusStatements` column on universities.

### Announcements

Each classroom has an **Announcements** page, beside Syllabus in the classroom's tabs.

- **Posting.** The classroom's teacher and the Admin post an announcement with a title and a text, formatted with the toolbar if wanted, and may pin it to the top. They can edit, pin, unpin and delete announcements while the classroom is open; once it is closed the announcements stay readable and cannot be changed. A department chair, dean or president who can view the classroom reads them but cannot post.
- **Students.** A student opens **Announcements →** on the course page, or the Announcements tab of My grades or the syllabus, at `/announcements/<classroom id>`, and only for a classroom they sit in. Pinned announcements come first, then the newest.
- **New and seen.** The course page shows how many announcements are new since the student last opened the page, and those are marked **New** on that visit. The teacher sees, under each announcement, how many students have opened the page since it was posted.
- **No email.** Announcements are shown on the site only.

The `announcements` migration adds the `Announcement` table and a column on the roster recording when each student last looked.

### Forum

Each classroom has a forum at `/forum/<classroom id>`: **Forum** in the classroom's tabs for staff, and **Forum →** on the course page for its students.

| Who | What they may do |
| --- | --- |
| Students in the classroom | Start a thread, reply, edit their own posts, delete their own replies, and delete a thread of their own that nobody has replied to. |
| The classroom's teacher and the Admin | Everything a student may, plus delete any reply or thread, pin a thread to the top, and lock a thread so it takes no more replies. They may still reply in a locked thread. |
| A department chair, dean or president who can view the classroom | Read only. |
| Anyone else | Not found. |

- **Threads.** A thread has a title, an opening message and the chapter of the course it is about; the chapter must be chosen. The forum shows a filter for each chapter that has a thread. Pinned threads come first, then the most recently active.
- **Posts.** Text with light formatting from the toolbar described under Formatting toolbar below. A teacher's posts carry a **Teacher** label. An edited post shows when it was edited. The opening post is removed only by deleting its thread.
- **New activity.** A thread is marked **New** when someone else has posted in it since the person last opened the forum, and a student's course page shows the count.
- **Closing.** When the classroom is closed the forum stays readable and takes no more posts or changes.

The `forum` migration adds the `ForumThread`, `ForumPost` and `ForumVisit` tables.

### Formatting toolbar

The message boxes of the forum (new thread, reply, edit) and of announcements carry a toolbar: **Bold**, **Italic**, **Bulleted list**, **Numbered list**, **Quote**, **Link**, **Code**, and **Preview**.

- **How it works.** A button puts simple marks around the selected text, or around sample words when nothing is selected: `**bold**`, `*italic*`, `` `code` ``, `[words](https://address)`, and `- `, `1. ` or `> ` at the start of a line. The marks can also be typed by hand. **Preview** shows the message as others will see it; **Edit** returns to the box.
- **What is stored.** The text as typed, marks included. It is formatted each time it is shown.
- **Safety.** Everything typed is shown as text; only these marks become formatting, and a link is made only from an address starting with `http://` or `https://`. HTML typed into a message appears as written and is never run.
- **Older messages.** Posts and announcements written before the toolbar read as they did, with their line breaks.

The syllabus keeps its own rule for typed sections (a blank line between paragraphs, a short line as a heading) and has no toolbar.

### Assignments

An assignment is written work a teacher sets in a classroom, taken from one lesson of the course. Each classroom has an **Assignments** page; a lesson page also offers the teacher a link that opens the form with that lesson chosen.

- **Setting one.** The teacher picks the lesson (listed by chapter), writes the task, sets the time it opens, the time it is due and a weight, and ticks the students it is for. Every student of the classroom is ticked to start.
- **Doing the work.** A student finds it on **My assignments**, on the lesson page and from their course page, once it has opened. They type an answer on the site, may save a draft, and hand it in. A draft is not shown to the teacher. They can hand in again until it is graded.
- **Due time.** Work handed in after the due time is accepted and marked late. There is no automatic penalty; the teacher decides the grade.
- **Grading.** The teacher reads each handed-in answer and gives a grade from 0 to 100 with optional feedback. **Return to student** takes the grade back so the student can revise and hand in again.
- **In the gradebook.** A graded assignment counts in the classroom grade by its weight, alongside the exams; both sets of weights are set on the Gradebook page. While the classroom is open, work not yet graded is left out of the grade so far. A student who was not given an assignment is not affected by it.
- **At closing.** An assignment that was never handed in counts as zero in the final grade, as an exam not taken does. A classroom cannot be closed while handed-in work is waiting for a grade.
- **Who may set and grade.** The classroom's teacher and the Admin, under the Classrooms entitlement. A department chair, dean or president may look but not change.

Times are entered and shown in the server's time zone. Only typed answers are supported; there are no file uploads and no notifications. The `assignments` migration adds two tables, `Assignment` and `AssignmentWork`.

### Departments

A department groups courses, such as the Science Department. A classroom belongs to the department of its course, so nothing is assigned classroom by classroom. **Departments**, under Campus in the staff bar, is open to anyone whose role has Read on the Departments resource (the Admin by default) and to the chair of a department.

- **Setting up.** On the Departments page, **Set up from subjects** creates one department for each Course Library subject that has courses (Science Department, Nursing Department, and so on) and places every course that has none. It can be run again after new courses are imported; existing departments and courses already placed are left alone. The Admin can also create a department by hand, rename it, move courses between departments and delete it. Deleting a department keeps its courses, classrooms and results; the courses are left without a department until placed again.
- **Roll-up.** Results roll up from students to classrooms, to courses, to departments. Every student counts equally at each level: a course's average is the mean of all its students' grades across its classrooms, not the mean of its classroom averages, and a department's average is the mean over all students in its courses' classrooms. A student in two classrooms counts once in each.
- **Final and in progress.** Final figures come from closed classrooms and use the grades saved at closing. In-progress figures come from open classrooms and use grades so far; students with no exam taken yet have no grade and are left out. The two are always shown separately. Passed counts students at or above their course's pass mark.
- **Department chair.** The Admin can name a Department Chair account as chair of a department; only accounts with that role are offered. The chair sees that department's page and can open every classroom of its courses, with the gradebook, charts, pacing, question analysis and grade export, but cannot change a classroom they do not teach. Other Teachers do not see departments unless the Admin switches on Read for Teachers in the entitlements table, which shows them every department's roll-up.
- **A course without a department** works as before; its classrooms simply do not appear in any roll-up.

The `departments` migration adds the `Department` table and a `departmentId` column on `Course`. The later `organizations` migration replaces that column with the `DepartmentCourse` table.

### Colleges

A college groups related departments, such as a College of Business holding the Business and Economics departments. **Colleges**, under Campus in the staff bar, is open to anyone whose role has Read on the Colleges resource (the Admin by default) and to the dean of a college. Set up departments first; colleges are built from them.

- **Setting up.** On the Colleges page, **Set up suggested colleges** creates these colleges and places every department that has none: College of Business (Business, Economics); College of Science and Mathematics (Science, Physics, Mathematics, Computer Science); College of Health Sciences (Nursing); College of Humanities and Social Sciences (Social Sciences, History, Philosophy). A college is created only if it has a department to hold, departments are matched by the names "Set up from subjects" gives them, and it can be run again. The Admin can also create a college by hand, rename it, move departments between colleges and delete it. Deleting a college keeps its departments, courses, classrooms and results. The suggested list is `SUGGESTED_COLLEGES` in `lib/colleges.ts`.
- **Roll-up.** Results roll up one more level: students, classrooms, courses, departments, college. Every student still counts equally, so a college's average is the mean of all the students' grades in its departments, not the mean of the department averages. Final and in-progress figures are shown separately, as for departments.
- **Dean.** The Admin can name a Dean account as dean of a college; only accounts with that role are offered. The dean sees that college's page, its departments' pages and every classroom of their courses, but cannot change a classroom they do not teach.
- **A department without a college** works as before; its results simply do not appear in any college.

The `colleges` migration adds the `College` table and a `collegeId` column on `Department`.

### Universities

A university groups colleges and is the top of the roll-up. There can be more than one university; a college belongs to one of them. **Universities**, under Campus in the staff bar, is open to anyone whose role has Read on the Universities resource (the Admin by default) and to the president of a university. Set up departments and colleges first.

- **Setting up.** On the Universities page the Admin names a new university. A tick box, on by default, places every college that has no university in it, so the first university takes all the colleges in one step. On the university's page the Admin can rename it, move colleges in or out and delete it. Deleting a university keeps its colleges and everything under them. The platform does not insist on two or more colleges; a university can hold any number.
- **Roll-up.** Students, classrooms, courses, departments, colleges, university. Every student still counts equally, so a university's average is the mean of all the students' grades in its colleges, not the mean of the college averages. Final and in-progress figures are shown separately.
- **President.** The Admin can name a President account as president of a university; only accounts with that role are offered. The president sees that university's page, its colleges and departments, and every classroom under them, but cannot change a classroom they do not teach.
- **A college without a university** works as before; its results simply do not appear in any university.

**Attaching one level to the next.** Each link can be made from either end, by anyone with Assign on the level above:

| To attach | From the parent | From the child |
| --- | --- | --- |
| A college to a university | University page, **Colleges in this university**: tick the colleges | College page, **University** box |
| A department to a college | College page, **Departments in this college**: tick the departments | Department page, **College** box |
| A course to a department | Department page, **Courses in this department**: tick the courses | Any of the course's classroom pages, **Department** box |

A classroom is never attached by itself. It belongs to its course, so placing the course places every classroom of it, and the classroom page says so. A college or department cannot hold a classroom directly.

The whole structure, from the top: University, College, Department, Course, Classroom, Student. Each level has one view-only role named by the Admin (president, dean, chair), and the classroom's own teacher is the only Teacher who can change it.

The `universities` migration adds the `University` table and a `universityId` column on `College`.

### Organizations

One installation can serve several organizations, such as a number of churches, each kept apart from the others. An organization owns its people, classrooms, departments, colleges, universities, lesson references and the exams its teachers write, and with them everything recorded under those: enrolments, exam attempts, grades, lesson progress, notes and highlights, assignments and submitted work, announcements, syllabi and forum posts. People in one organization never see another's.

- **Shared by all.** Courses, their chapters and lessons, the supplied lesson plans, and the exams and practice sets that come with a book are the same for every organization.
- **The home organization.** The installation starts with one organization, named Stilus LMS and marked as home. Everything that existed before this feature belongs to it. Its Admin runs the site: only the home organization can change a course's pass mark, the entitlements table, or a supplied exam, because those apply to everyone.
- **Other organizations.** Each has an Admin of its own, with the same pages as the home Admin but limited to that organization. Create one from the terminal with `npx tsx scripts/create-organization.ts`, which asks for the organization's name and its Admin's name, email and starting password.
- **Departments and courses.** A course can sit in a department of each organization, one per organization, so each arranges its own campus.
- **One email, one organization.** An email address signs in to a single account, so it cannot be used again in a second organization. Someone creating an account with an email in use elsewhere is told that it exists, and nothing more.
- **Books that may not be used commercially.** Most OpenStax books are under CC BY-NC-SA, which forbids commercial use. Each course carries a mark, set from its licence when it is first imported, and each organization carries a switch. An organization that is switched off does not see marked courses anywhere, nor its own classrooms, grades, attempts and notes for them; those records are kept and return if it is switched on. The home organization starts switched on, so the site behaves as before; every other organization starts switched off. The platform's Admin sets both on **Organizations and licences**, under Administration: the switch for each organization, and the mark on each course, which should be cleared only with the publisher's written permission. The switch only hides courses. Whether an organization's use is commercial is for the platform's owner to judge.
- **How the separation is kept.** Every database request from a page passes through a filter in `lib/db.ts` that adds the signed-in person's organization. `npx tsx scripts/check-tenancy.ts` confirms that every table is either shared or placed under an organization, and should be run after any change to the schema. Where two requests save the same new record at the same instant, such as one lesson opened in two tabs, the filter tries the second again so that it updates the first's row.

The `non_commercial_courses` migration adds `nonCommercial` to `Course` and `nonCommercialUse` to `Organization`. The `organizations` migration adds the `Organization` and `DepartmentCourse` tables and an `organizationId` column on `Learner`, `Classroom`, `Department`, `College`, `University`, `LessonReference` and `Assessment`, and moves each course's department from `Course.departmentId` into `DepartmentCourse`.

### Passwords and sign-in limits

Every person can change their own password, and a password chosen by someone else never stays in use.

- **My account.** Clicking the name or initial in the top bar opens a page for changing the password. It asks for the current one and signs out every other device.
- **Temporary passwords.** A password set when an account is created or reset must be replaced at the next sign-in; no other page opens until it is.
- **Forgotten passwords.** A Teacher or the Admin resets the accounts they manage on the accounts page. For any account, the Admin's included, run `npx tsx scripts/reset-password.ts` on the server.
- **Sign-in limit.** Five wrong passwords for one email within 15 minutes lock that email for 15 minutes. Unknown emails get the same message and take the same time. A second limit per caller address applies only behind a reverse proxy that reports the address.

The author's pass over every page, route and server action found the pages, Exam Builder, accounts and reports checked correctly, and fixed these six gaps:

| Where | Gap | Fix |
| --- | --- | --- |
| Book images | Served without a sign-in | Sign-in required; an image file cannot run scripts as the site |
| Highlights, bookmarks and page notes | Could be attached to a lesson in an unassigned course | Course access checked |
| Practice results | Could be recorded for an unassigned course or an unpublished set | Course access and published status checked |
| Exam submission | An attempt begun before a course was unassigned could still be submitted | Course access rechecked |
| Continue where you left off | Listed lessons from a course since unassigned | Filtered to assigned courses |
| Sessions | Expired sessions were never removed | Cleared at each sign-in |

These protections add one field and one table, created by the `sign_in_protection` migration.

## Verify the installation

A working install passes these thirty-one checks.

- [ ] Opening the site while signed out leads to the sign-in page, and the **License** tab is still readable.
- [ ] Signed in as the Admin, the Course Library shows a card for each imported course, and the subject filters and search box narrow the list.
- [ ] A course page lists its chapters, and each chapter lists its lessons numbered 1, 2, 3.
- [ ] The course's **Roadmap** tab draws a chart with one pill per chapter and a red path from Start to Course complete.
- [ ] A lesson shows text, figures and formulas; a lesson from Calculus Volume 1 or College Physics 2e is a good formula test.
- [ ] Ctrl+K opens search; a word from a lesson's body finds that lesson and opens the right page.
- [ ] Selecting text offers **Highlight**; the highlight is still there after a reload and appears on **Student Notes**.
- [ ] **Export all as Markdown** on Student Notes downloads a `.md` file.
- [ ] **Chapter review →** on a chapter card opens that chapter's review; text highlighted there is still marked after a reload and appears on Student Notes labelled **Chapter review**.
- [ ] On a screen at least 1440 pixels wide, the study panel appears to the right of the lesson.
- [ ] A chapter with an exam shows **Take the exam**; submitting it shows a score and a review of each question.
- [ ] A lesson with a practice set shows it on the lesson's last page, with feedback after each answer.
- [ ] **Course Metrics** shows the lesson, practice and exam activity just created.
- [ ] On **Accounts**, under Administration, creating a Student with one course works; signed in as that Student, only that course appears.
- [ ] A Teacher account with a course can create a draft in the **Exam Builder**, and a second Teacher can verify it.
- [ ] Signed in as a Teacher, Reports lists the course with that Student; the roster shows the Student's activity and downloads as a CSV file. Signed in as the Student, the Reports address shows a not-found page.
- [ ] A newly created Student is asked to choose a password at first sign-in and can open nothing else until it is done; six wrong passwords in a row for one email show the too-many-tries message.
- [ ] Signed in as the Admin, the staff bar shows **Teaching**, **Campus** and **Administration**; each lists its pages when pointed at and opens a page of cards when clicked.
- [ ] In a classroom with a student, a Teacher sets an assignment from a lesson; signed in as that Student, it appears on **My assignments** and can be handed in; the Teacher's grade then shows in the classroom's Gradebook and on the Student's **My grades**.
- [ ] **References** on a lesson opens its reference page; a Teacher with the course adds a reference there, and a Student in the course sees it but has no form to add one.
- [ ] A Teacher opens a classroom's **Syllabus**, saves and publishes it; a Student in that classroom then reads it from **Syllabus →** on the course page, with a week-by-week schedule covering the classroom's dates.
- [ ] Two classrooms created for the same course and start month, with the ID box left blank, get IDs ending in `-01` and `-02`; typing an ID already in use is refused.
- [ ] A Teacher posts an announcement in a classroom; a Student in it sees **Announcements (1 new)** on the course page, reads it, and the count is gone on the next visit.
- [ ] A Student starts a thread in a classroom's **Forum**; the Teacher replies and locks it; the Student can then read the thread but has no reply box.
- [ ] On an account's page the Admin is offered Department Chair, Dean and President as roles and a Teacher is not; a department's chair box lists only Department Chair accounts.
- [ ] The Course Library lists the Bible courses from Genesis to Revelation, and **Genesis (KJV)** opens as fourteen units; **Ruth (KJV)** is among them; a Teacher assigned to it opens **Lesson plans for leaders** and sees four sessions, and a Student assigned to it sees no such link.
- [ ] `npx tsx scripts/check-tenancy.ts` reports that all 36 tables are placed.
- [ ] After `npx tsx scripts/create-organization.ts` adds a second organization, its Admin signs in, is asked to choose a password, and sees none of the home organization's accounts or classrooms; the address of a home classroom shows a not-found page.
- [ ] The home organization's Admin sees **Organizations and licences** under Administration, listing both organizations; the second organization's Admin does not.
- [ ] With an OpenStax book under CC BY-NC-SA imported, the second organization's Course Library and search do not show it until the home Admin presses **Allow them** for that organization.
- [ ] The line at the top of every page and the **License** tab name the platform's owner, and the sign-in page says whose product Stilus LMS is.

If themes do not switch or a page looks unstyled after an update, stop the site, run `rm -rf .next` in the app folder and start it again.

## Operate and update

Day to day the platform needs two commands to start and one to stop.

| Task | Command |
| --- | --- |
| Start the database | `cd /data/openstax-lms && docker compose up -d` |
| Start the site | `cd /data/openstax-lms/app && npm run dev` |
| Stop the site | Ctrl+C in its terminal |
| Stop the database | `cd /data/openstax-lms && docker compose stop` |
| Back up the database | `docker compose exec db pg_dump -U lms lms > lms-backup.sql` |
| Restore a backup | `docker compose exec -T db psql -U lms lms < lms-backup.sql` (into an empty database) |

To apply a code update:

```bash
cd /data/openstax-lms/app
git pull
npm install
npx prisma migrate deploy
npx prisma generate
npx tsc --noEmit
npx tsx scripts/check-tenancy.ts
rm -rf .next
npm run dev
```

Re-running an import script for a book updates that book's lesson text in place. The backup and restore lines are standard PostgreSQL commands and have not yet been exercised on this install. Re-running the question generators rewrites generated exam files; exam attempts taken before a rewrite may no longer line up with their questions.

## Run the production build

The production build is the compiled, faster form of the site, run as a service that starts with the computer. These steps set it up for a home network: people on the same network open it by the computer's address, and nothing is exposed to the internet.

1. **Home-network setting.** In production the sign-in cookie is marked Secure, so browsers send it only over HTTPS. A home network uses plain `http://`, so without this setting sign-in appears to work and then returns to the sign-in page on every computer except the server itself. Create the file `.env.production` in the app folder with one line:

   ```
   SESSION_COOKIE_SECURE=false
   ```

   Delete this file when the site is put behind HTTPS.

2. **Build.** Stop the development server first. The build downloads the fonts, so it needs an internet connection.

   ```bash
   cd /data/openstax-lms/app
   npm run build
   ```

   The build is stricter than development mode. If it stops with an error, fix what it reports and run it again.

3. **Install the service.**

   ```bash
   bash deploy/install-service.sh
   ```

   The script writes a systemd service named `stilus-lms` that runs the build on port 3000 as your user, makes the database's Docker container restart with the computer, starts the service and prints the addresses to open. To use another port: `PORT=8080 bash deploy/install-service.sh`.

4. **Open it** from another computer on the network at the address the script printed, for example `http://192.168.1.171:3000`, and sign in.

Day to day:

| Task | Command |
| --- | --- |
| See whether it is running | `systemctl status stilus-lms` |
| Follow the log | `journalctl -u stilus-lms -f` |
| Stop or start it | `sudo systemctl stop stilus-lms` / `sudo systemctl start stilus-lms` |
| Back up the database | `bash deploy/backup-db.sh` |

**After changing the code**, the running site does not change until it is rebuilt:

```bash
cd /data/openstax-lms/app
npx prisma migrate deploy      # applies any new migrations
npx prisma generate
npm run build
sudo systemctl restart stilus-lms
```

**Development alongside production.** `npm run dev -- -p 3001` runs the development mode on another port while the service keeps port 3000. Both use the same database, so anything changed while developing is changed for real. Do not run `npm run build` while testing in development mode on the same folder; stop one first.

**Backups.** `deploy/backup-db.sh` saves a dated, compressed copy of the database to `/data/openstax-lms/backups` and keeps the newest 14. To run it every night at 2:15, add this line with `crontab -e`:

```
15 2 * * * /bin/bash /data/openstax-lms/app/deploy/backup-db.sh >> /data/openstax-lms/backups/backup.log 2>&1
```

**Keeping it on the home network.** A home router does not pass outside connections to port 3000 unless a port-forwarding rule is added, so leave that off. Reaching the site from the internet needs a reverse proxy with HTTPS in front of it, a domain name, and the `.env.production` file removed; that is a separate piece of work.

## Licensing and attribution

Stilus LMS follows the same structure as OpenStax's own projects: the software is under the GNU Affero General Public License, version 3, and the course content keeps its Creative Commons licenses. This section records the facts for Rice's review; it is not legal advice.

| Material | Owner | Terms | How the platform handles it |
| --- | --- | --- | --- |
| Platform code and design | Stilus Technologies LLC | AGPL 3.0 (version 3 only, not "or later"). | A `LICENSE` file at the top of the repository, `AGPL-3.0-only` in `package.json`, a notice at the top of every page, and a **License** tab with the full text and a link to the source repository. |
| Textbook content | OpenStax, Rice University | Creative Commons, set per book. In the books' source files as read on 5 December 2026, 45 of the 48 registered books are CC BY-NC-SA 4.0, which forbids commercial use, and 3 are CC BY 4.0: Physics, Introduction to Intellectual Property, and Life, Liberty, and the Pursuit of Happiness. | Each course stores its book's license. A course under a non-commercial licence is marked and is hidden from every organization not cleared for it (see Organizations). Every lesson page ends with an attribution line naming the book, OpenStax, the license and the openstax.org address, and states that the text was converted to HTML. |
| Question-bank content | Rice University | The bank's [copyright page](https://exercises.openstax.org/copyright) says many questions carry a Creative Commons Attribution license and that each question has its own details. | Each generated file carries a credit line to OpenStax Exercises and Rice University. Only questions whose answers the bank already publishes are used. |

Points for Rice to decide or confirm:

- **Same license as OpenStax's software.** `rex-web`, `tutor-js`, `openstax-cms`, `highlights-api` and `open-search` each carry an AGPL 3.0 `LICENSE` file; the Stilus LMS `LICENSE` text was copied from `rex-web`.
- **Version 3 only.** The author chose "version 3" over "version 3 or later". OpenStax's `exercises` repository uses the "or later" wording; the grant can be widened if Rice prefers.
- **Share-alike content.** Lessons converted from CC BY-NC-SA books are adaptations and carry that license; the platform is non-commercial as built.
- **Name and logo.** The platform was first called StaxLib and was renamed Stilus LMS so that its name and logo no longer echo the OpenStax name. Stilus is the Latin word for a writing stylus. The name has not had a trademark search, and an unrelated Spanish proofreading product is also called Stilus. The AGPL does not license the name or logo as trademarks.
- **Answer keys.** The platform shows correct answers and explanations to learners after each practice question and after an exam is submitted. Rice may have a view on exposing bank answers this way.
- **AI tools.** An OpenStax help article, [Using OpenStax Content with AI Tools](https://help.openstax.org/0TO6f0000003F84GAE), describes conditions for such use. The platform does not send book text to any AI model.

## Review notes

The code is ready for a technical review and has been in public use since the DigitalOcean launch. It is not ready for large-scale deployment, and the gaps below are the reasons.

| Area | Current state | Needed before wider deployment |
| --- | --- | --- |
| Run mode | The public copy runs as a production build under systemd on a DigitalOcean droplet. The author's workstation copy runs with `npm run dev` or as a production build under systemd on a home network, over plain HTTP with the Secure cookie flag switched off (see "Run the production build"). | For anything beyond a home network: a reverse proxy with HTTPS, the `.env.production` override removed, and security response headers. |
| Scale | One application droplet and a managed PostgreSQL database, with a handful of accounts. No load testing. | Load tests, connection pooling, a hosted or replicated database. |
| Sign-in | Written for this project: scrypt password hashes, a 30-day session cookie (HTTP-only, SameSite Lax, Secure in production). A password set by someone else is temporary and must be replaced at the next sign-in; people change their own on a My account page. Five wrong passwords for one email in 15 minutes lock that email for 15 minutes. | An independent security review. There is no reset by email, email verification, two-step sign-in or single sign-on. The per-address sign-in limit only works behind a reverse proxy. No security response headers are set. |
| Roles and access | Admin, Teacher and Student, with an editable entitlements table and per-course assignment. Checks are made on each page and server action. | An independent review of the access checks. The author's own pass over every route found and fixed six gaps, listed under Passwords and sign-in limits. Also an audit log of administrative actions and account deletion. |
| Lesson images | Served only to signed-in people, with headers that stop an image file running scripts. They are not limited to the courses a person has. | Decide whether media should follow course access. |
| Assignments | Typed answers only, graded by hand as a percent. Times use the server's time zone. | File uploads, notifications when work is set or graded, per-person time zones, and a decision on late penalties. |
| Accessibility | Built with labels, keyboard paging and reduced-motion support, but never audited. The roadmap chart has a table alternative. | A WCAG audit and screen-reader testing. |
| Automated tests | Two scripts, for a test database only: `test-tenancy.ts` checks that one organization cannot read or change another's rows, and `test-licences.ts` that marked courses are hidden. Nothing else is automated; other features were checked by hand and with throwaway browser scripts against a stand-in database. | A test suite and continuous integration. |
| Search | Lesson text is matched with a case-insensitive scan and no dedicated index. | A full-text or trigram index for many concurrent users. |
| Fixed paths | The content folder and database volume are written into `lib/books.ts` and `docker-compose.yml`. | Move both to configuration. |
| Content conversion | All registered books convert with no unrecognised CNXML tags. Rendering was spot-checked, not proofread. | A content QA pass per book, especially formulas and tables. |
| Question coverage | About a quarter of chapters get exams from book review questions; bank coverage depends on which answers are published. Twenty-four of the 47 loaded books have no generated exams. | Authored question sets (the Exam Builder now supports this), or access to bank answers that are not public. |
| Question fidelity | Questions with formulas, pictures or tables are dropped because exams render plain text and code only. | Rich rendering in exams (MathML and images). |
| Roadmap estimates | Study hours come from text length and question counts, not from measured learner time. The pass mark starts at 70% for every course. | Calibrate against real usage; set a pass mark for each course. |
| Privacy | Stores names, email addresses, password hashes, progress, notes and exam attempts. Reports show Teachers the progress and exam results of Students in their courses, and the roster can be downloaded as a file that then sits outside the platform. No privacy policy or data-deletion tool. | Policy, consent and retention decisions; FERPA and GDPR review for institutional use. |

Two things to know about how the code was produced:

- **AI assistance.** The application code and this guide were written with an AI assistant (Claude) under the author's direction and tested by the author on his own machine. Reviewers should read the code on that basis.
- **Files outside the repository.** `docker-compose.yml` and the `.env` file live outside the application's git repository; the first is reproduced and the second described in this guide. The two hand-written files for Astronomy 2e travel in the repository's `authored/` folder.

## Appendix: courses and scripts

### Registered courses

The name in the right-hand column is the one passed to every script.

| Subject | Course names |
| --- | --- |
| Science | `astronomy-2e`, `biology-2e`, `microbiology`, `anatomy-and-physiology-2e`, `chemistry-2e`, `organic-chemistry` |
| Mathematics | `calculus-volume-1`, `prealgebra-2e`, `college-algebra-2e`, `precalculus-2e`, `introductory-statistics-2e` |
| Physics | `university-physics-volume-1`, `university-physics-volume-2`, `university-physics-volume-3`, `college-physics-2e`, `college-physics-ap-courses-2e`, `physics` |
| Economics | `principles-economics-3e` |
| Business | `introduction-business-2e`, `business-ethics`, `business-law-i-essentials-2e`, `principles-management`, `organizational-behavior`, `entrepreneurship`, `principles-marketing`, `principles-finance-2e`, `principles-financial-accounting`, `principles-managerial-accounting`, `introduction-intellectual-property`, `foundations-information-systems`, `workplace-software-skills` |
| Computer Science | `introduction-python-programming`, `principles-data-science` |
| Philosophy | `introduction-philosophy-2e` |
| History | `us-history`, `world-history-volume-1`, `world-history-volume-2`, `life-liberty-and-pursuit-happiness` |
| Social Sciences | `psychology-2e`, `introduction-sociology-3e`, `american-government-4e`, `introduction-political-science`, `introduction-anthropology`, `lifespan-development`, `introduction-behavioral-neuroscience` |
| Nursing | `nutrition`, `pharmacology`, `population-health` |

### Scripts

All scripts run from `/data/openstax-lms/app`.

| Command | Purpose |
| --- | --- |
| `npx tsx scripts/create-admin.ts` | Create the first account on a new install and make it the Admin. |
| `npx tsx scripts/make-admin.ts <email> [--replace]` | Make an existing account the Admin; `--replace` hands the role over and makes the former Admin a Teacher. |
| `npx tsx scripts/create-organization.ts` | Add an organization, such as a church, with an Admin account of its own. |
| `TENANCY_TEST=1 npx tsx scripts/test-licences.ts` | On a test database only: prove that marked courses are hidden from an organization that is switched off. |
| `TENANCY_TEST=1 npx tsx scripts/test-tenancy.ts` | On a test database only: prove that one organization cannot read or change another's rows. |
| `python3 scripts/build-data-model.py` | Redraw `docs/DATA-MODEL.md`, its diagrams and the browsable `docs/data-model/index.html` from the schema. Run it after any change to the schema. |
| `npx tsx scripts/check-tenancy.ts` | Confirm that every table is shared or placed under an organization. Run it after changing the schema. |
| `npx tsx scripts/setup-kjv-campus.ts` | Set the Bible courses out as a university, two colleges and eight departments, with a classroom for each course. |
| `npx tsx scripts/import-kjv.ts` | Bring in, or put right, the Bible courses, their units and their lesson plans. |
| `npx tsx scripts/assign-classroom-ids.ts` | Give an ID to every classroom that has none. |
| `npx tsx scripts/import-toc.ts <book>` | Create or update a course's chapters and lessons. |
| `npx tsx scripts/import-content.ts <book>` | Convert and store lesson text and its search index. |
| `npx tsx scripts/import-summaries.ts <book>` | Build lesson summaries. |
| `python3 scripts/harvest-questions.py <book> [--dry-run]` | Generate exam and practice files from the book's review questions. |
| `python3 scripts/fetch-bank-questions.py <book> [--dry-run]` | Generate exam and practice files from OpenStax Exercises. |
| `npx tsx scripts/import-assessments.ts <book>` | Load a book's exam and practice files into the database. It leaves teacher-built exams alone. |
| `npx tsx scripts/build-search-index.ts` | Rebuild the search text for every lesson. Only needed for lessons imported before search existed. |
| `node scripts/add-*-schema.mjs` (six files) | One-time helpers used on the author's machine to extend an older schema. A fresh install does not need them. |
